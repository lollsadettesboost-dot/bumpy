import asyncio

from . import notify, provision
from .db import db, now
from .executor import probe_channel, probe_guild


async def check(server: dict) -> tuple[str, str]:
    with db() as c:
        accounts = [dict(r) for r in c.execute(
            "SELECT * FROM accounts WHERE user_id=? AND enabled=1 AND token_enc IS NOT NULL ORDER BY id",
            (server["user_id"],))]
    if not accounts:
        return "attention", "no accounts"

    healthy, problems = 0, []
    for account in accounts:
        uid = account.get("discord_user_id")
        present, detail = await probe_guild(account, server["guild_id"])
        if not present and detail == "not a member" and server.get("invite_code"):
            joined, jdetail = await provision.join(account, server["invite_code"])
            if joined:
                await asyncio.sleep(1.5)
                await provision.overwrite(server["channel_id"], uid, provision.ACCOUNT_ALLOW)
                present, detail = await probe_guild(account, server["guild_id"])
            else:
                detail = jdetail
        if not present:
            problems.append(f"{account['label']}: {detail}")
            with db() as c:
                c.execute("UPDATE accounts SET status='attention',invite_state='absent',last_error=? WHERE id=?", (detail, account["id"]))
            continue
        ok, cdetail = await probe_channel(account, server["guild_id"], server["channel_id"])
        if ok:
            healthy += 1
            with db() as c:
                c.execute("UPDATE accounts SET status='ready',last_error=NULL WHERE id=?", (account["id"],))
        else:
            problems.append(f"{account['label']}: {cdetail}")
            with db() as c:
                c.execute("UPDATE accounts SET status='attention',last_error=? WHERE id=?", (cdetail, account["id"]))

    with db() as c:
        c.execute("UPDATE servers SET health_status=?,health_detail=?,last_check=? WHERE id=?",
                  ("ok" if not problems else "attention", "; ".join(problems)[:500], now(), server["id"]))

    if not problems:
        return "ok", "ready"
    need = 2 if server["bot_name"] == "DISBOARD" else 1
    if healthy < need:
        return "broken", f"{healthy} healthy, need {need}"
    return "attention", f"{healthy} healthy, {len(problems)} need attention"


async def sweep() -> None:
    with db() as c:
        rows = [dict(r) for r in c.execute(
            "SELECT * FROM servers WHERE state IN ('running','attention') AND coalesce(last_check,0)<?",
            (now() - 900,))]
    for server in rows:
        status, detail = await check(server)
        if status == "broken" and server["state"] == "running":
            with db() as c:
                c.execute("UPDATE servers SET state='attention',last_result=? WHERE id=?", (detail, server["id"]))
            await notify.push(server["user_id"], server["id"], "health", f"{server['guild_name']} paused: {detail}")
        elif status == "ok" and server["state"] == "attention":
            with db() as c:
                c.execute("UPDATE servers SET state='running',next_bump=? WHERE id=?", (now() + 30, server["id"]))
            await notify.push(server["user_id"], server["id"], "health", f"{server['guild_name']} recovered")
        await asyncio.sleep(1)