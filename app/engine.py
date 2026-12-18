"""Live scheduler. Gateway sockets, dispatch, confirmation, rotation."""
import asyncio, logging, os, random, threading, time
from dataclasses import dataclass, field

from . import catalog, executor, gateway, health, spacing, tasks
from .db import db, now
from .vault import open_

PENDING: dict[int, asyncio.Future] = {}


async def on_message(account_id: int, message: dict) -> None:
    app_ids = {v["app_id"] for v in catalog.all().values()}
    if message.get("author", {}).get("id") not in app_ids:
        return
    with db() as c:
        server = c.execute("SELECT * FROM servers WHERE channel_id=? AND state IN ('running','attention')",
                           (message["channel_id"],)).fetchone()
    if not server:
        return
    fut = PENDING.get(server["id"])
    if fut and not fut.done():
        kind, seconds = executor.classify(message.get("content", ""))
        fut.set_result((kind, seconds, message.get("id"), message.get("content", "")[:500]))


def eligible(server: dict, tried: set[int]) -> dict | None:
    """Least-recently-used, healthy, off cooldown, in the guild."""
    with db() as c:
        rows = [dict(r) for r in c.execute(
            """SELECT * FROM accounts WHERE user_id=? AND enabled=1 AND token_enc IS NOT NULL
               AND status='ready' AND invite_state='present'
               AND (cooldown_until IS NULL OR cooldown_until<=?)
               ORDER BY last_used IS NOT NULL, last_used, consecutive_fails, id""",
            (server["user_id"], now()))]
    rows = [r for r in rows if r["id"] not in tried]
    return rows[0] if rows else None


def pool_size(server: dict) -> int:
    with db() as c:
        return c.execute(
            "SELECT count(*) FROM accounts WHERE user_id=? AND enabled=1 AND token_enc IS NOT NULL "
            "AND status='ready' AND invite_state='present'", (server["user_id"],)).fetchone()[0]


def record(server: dict, account_id: int, kind: str, seconds: int | None, message_id: str | None, raw: str | None, latency: int) -> None:
    with db() as c:
        c.execute("INSERT INTO bumps(server_id,account_id,ts,ok,detail,message_id,raw,reason,latency_ms,sent_at,confirmed_at) "
                  "VALUES(?,?,?,?,?,?,?,?,?,?,?)",
                  (server["id"], account_id, now(), 1 if kind == "confirmed" else 0, kind, message_id, raw, kind,
                   latency, now(), now() if kind == "confirmed" else None))
        c.execute("UPDATE accounts SET last_used=? WHERE id=?", (now(), account_id))
        if kind == "confirmed":
            cooldown = seconds or catalog.get(server["bot_name"])["cooldown"]
            extra = random.randint(server["extra_min"], max(server["extra_min"], server["extra_max"]))
            c.execute("UPDATE servers SET last_bump=?,confirmed_at=?,next_bump=?,last_result='Bumped',failure_count=0,in_flight=0 WHERE id=?",
                      (now(), now(), now() + cooldown + extra, server["id"]))
            c.execute("UPDATE accounts SET consecutive_fails=0,last_error=NULL WHERE id=?", (account_id,))
        elif kind == "cooldown":
            wait = seconds or catalog.get(server["bot_name"])["cooldown"]
            c.execute("UPDATE servers SET next_bump=?,last_result='Cooldown',in_flight=0 WHERE id=?", (now() + wait, server["id"]))
            c.execute("UPDATE accounts SET cooldown_until=? WHERE id=?", (now() + wait, account_id))
        elif kind == "captcha":
            c.execute("UPDATE servers SET state='attention',last_result='Captcha',in_flight=0 WHERE id=?", (server["id"],))
            c.execute("UPDATE accounts SET status='attention',last_error='captcha' WHERE id=?", (account_id,))
        else:
            c.execute("UPDATE servers SET failure_count=failure_count+1,last_result=?,in_flight=0 WHERE id=?", (kind, server["id"]))
            c.execute("UPDATE accounts SET consecutive_fails=consecutive_fails+1,"
                      "status=CASE WHEN consecutive_fails>=3 THEN 'attention' ELSE status END WHERE id=?", (account_id,))


async def attempt(server: dict) -> None:
    need = catalog.get(server["bot_name"])["min_accounts"]
    if pool_size(server) < need:
        with db() as c:
            c.execute("UPDATE servers SET next_bump=?,last_result='not enough accounts',in_flight=0 WHERE id=?",
                      (now() + 300, server["id"]))
        return

    with db() as c:
        c.execute("UPDATE servers SET in_flight=1 WHERE id=?", (server["id"],))

    tried: set[int] = set()
    for _ in range(int(os.getenv("ATTEMPTS_PER_TICK", "2"))):
        account = eligible(server, tried)
        if not account:
            break
        tried.add(account["id"])
        result = await executor.send(account, server)
        if not result["ok"]:
            with db() as c:
                c.execute("UPDATE accounts SET consecutive_fails=consecutive_fails+1,last_error=? WHERE id=?",
                          (result["reason"], account["id"]))
            continue

        fut = asyncio.get_running_loop().create_future()
        PENDING[server["id"]] = fut
        try:
            kind, seconds, message_id, raw = await asyncio.wait_for(fut, timeout=float(os.getenv("CONFIRM_TIMEOUT", "45")))
        except asyncio.TimeoutError:
            kind, seconds, message_id, raw = "no reply", None, None, None
        finally:
            PENDING.pop(server["id"], None)

        record(server, account["id"], kind, seconds, message_id, raw, result.get("latency", 0))
        if kind == "confirmed":
            from .db import counter
            counter("bumps_total")
            if server["group_name"]:
                spacing.assign(server["group_name"], server["user_id"])
            return
        if kind in ("cooldown", "captcha"):
            return

    with db() as c:
        c.execute("UPDATE servers SET in_flight=0,next_bump=?,last_result='retry' WHERE id=?",
                  (now() + random.randint(45, 120), server["id"]))


async def tick() -> None:
    with db() as c:
        due = [dict(r) for r in c.execute(
            "SELECT * FROM servers WHERE state='running' AND in_flight=0 AND next_bump<=? ORDER BY next_bump,id LIMIT 3",
            (now(),))]
    for server in due:
        await attempt(server)


@dataclass
class Heartbeat:
    last_success: float = field(default_factory=time.monotonic)

    def healthy(self) -> bool:
        return time.monotonic() - self.last_success < 15


class Runner:
    def __init__(self):
        self.stop = threading.Event()
        self.heartbeat = Heartbeat()
        self.thread: threading.Thread | None = None
        self.gateways: dict[int, gateway.Gateway] = {}

    def start(self) -> None:
        self.thread = threading.Thread(target=self._boot, daemon=True)
        self.thread.start()

    def _boot(self) -> None:
        loop = asyncio.new_event_loop()
        asyncio.set_event_loop(loop)
        loop.run_until_complete(self._main())

    async def _sync(self) -> None:
        with db() as c:
            rows = {r["id"]: r for r in c.execute("SELECT id,token_enc,enabled,status FROM accounts WHERE token_enc IS NOT NULL")}
        for aid in list(self.gateways):
            if aid not in rows or not rows[aid]["enabled"]:
                await self.gateways.pop(aid).close()
        for aid, row in rows.items():
            if row["enabled"] and row["status"] != "banned" and aid not in self.gateways:
                gw = gateway.Gateway(aid, open_(row["token_enc"]), on_message)
                self.gateways[aid] = gw
                asyncio.create_task(gw.start())

    async def _main(self) -> None:
        await self._sync()
        last_sweep = last_sync = 0.0
        while not self.stop.is_set():
            try:
                await tick()
                self.heartbeat.last_success = time.monotonic()
                if time.monotonic() - last_sweep > 900:
                    last_sweep = time.monotonic()
                    asyncio.create_task(health.sweep())
                if time.monotonic() - last_sync > 30:
                    last_sync = time.monotonic()
                    asyncio.create_task(self._sync())
                asyncio.create_task(tasks.run_due())
            except Exception:
                logging.exception("[engine] tick failed")
            await asyncio.sleep(1)
        for gw in self.gateways.values():
            await gw.close()

    def shutdown(self) -> None:
        self.stop.set()
        if self.thread:
            self.thread.join(timeout=10)