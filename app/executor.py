import asyncio, json, os, re, time
import httpx

from . import catalog, gateway
from .db import db, now
from .vault import open_

API = "https://discord.com/api/v10"
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"

CONFIRM = re.compile(r"bump\s+(done|complete|successful)|bumped\s+(your|the)\s+server|:thumbsup:", re.I)
COOLDOWN = re.compile(r"wait|next\s+bump|again\s+in|in\s+\d+\s*(?:second|minute|hour)", re.I)
DURATION = re.compile(r"(\d+)\s*(second|minute|hour)s?\b", re.I)
CAPTCHA = re.compile(r"captcha|hcaptcha|verify\s+you\s+are\s+human", re.I)
DENIED = re.compile(r"missing\s+access|no\s+permission|don'?t\s+have\s+permission", re.I)


def headers(token: str) -> dict[str, str]:
    return {"authorization": token, "user-agent": UA, "content-type": "application/json"}


def client(proxy: str | None = None) -> httpx.AsyncClient:
    return httpx.AsyncClient(timeout=25, proxy=proxy or os.getenv("PROXY_URL") or None)


async def resolve_command(c: httpx.AsyncClient, app_id: str, name: str) -> tuple[str, str]:
    with db() as d:
        row = d.execute("SELECT command_id,version,fetched_at FROM command_cache WHERE app_id=?", (app_id,)).fetchone()
    if row and row["fetched_at"] > now() - 3600:
        return row["command_id"], row["version"]
    r = await c.get(f"{API}/applications/{app_id}/commands")
    r.raise_for_status()
    for cmd in r.json():
        if cmd.get("name") == name:
            with db() as d:
                d.execute("INSERT INTO command_cache(app_id,command_id,version,name,fetched_at) VALUES(?,?,?,?,?) "
                          "ON CONFLICT(app_id) DO UPDATE SET command_id=excluded.command_id,version=excluded.version,fetched_at=excluded.fetched_at",
                          (app_id, cmd["id"], cmd.get("version"), name, now()))
            return cmd["id"], cmd.get("version", "1")
    raise LookupError(f"{name} not published by {app_id}")


def classify(content: str) -> tuple[str, int | None]:
    if CAPTCHA.search(content):
        return "captcha", None
    if CONFIRM.search(content):
        return "confirmed", None
    m = COOLDOWN.search(content)
    if m:
        durations = DURATION.findall(content)
        seconds = sum(int(value) * {"second": 1, "minute": 60, "hour": 3600}[unit.lower()]
                      for value, unit in durations) if durations else None
        return "cooldown", seconds
    if DENIED.search(content):
        return "denied", None
    return "unknown", None


async def send(account: dict, server: dict) -> dict:
    token = open_(account["token_enc"])
    session = gateway.session_for(account["id"])
    if not session:
        return {"ok": False, "reason": "no gateway session"}
    bot = catalog.get(server["bot_name"])
    app_id = server["app_id"] or bot["app_id"]
    async with client(account["proxy"]) as c:
        try:
            command_id, version = await resolve_command(c, app_id, bot["command"])
        except (httpx.HTTPError, LookupError) as e:
            return {"ok": False, "reason": f"discovery: {type(e).__name__}"}
        body = {
            "type": 2, "application_id": app_id, "guild_id": server["guild_id"],
            "channel_id": server["channel_id"], "session_id": session,
            "nonce": str(int(time.time() * 1000) << 22),
            "data": {"type": 1, "name": bot["command"], "options": [], "version": version, "id": command_id},
        }
        started = time.monotonic()
        try:
            r = await c.post(f"{API}/interactions", headers=headers(token), content=json.dumps(body))
        except httpx.HTTPError as e:
            return {"ok": False, "reason": f"network: {type(e).__name__}"}
        latency = int((time.monotonic() - started) * 1000)
        if r.status_code == 401:
            return {"ok": False, "reason": "invalid token", "latency": latency}
        if r.status_code == 429:
            await asyncio.sleep(min(float(r.headers.get("retry-after", "5")), 30))
            return {"ok": False, "reason": "rate limited", "latency": latency}
        if r.status_code not in (200, 204):
            return {"ok": False, "reason": f"http {r.status_code}", "latency": latency}
        return {"ok": True, "latency": latency, "app_id": app_id}


async def probe_channel(account: dict, guild_id: str, channel_id: str) -> tuple[bool, str]:
    token = open_(account["token_enc"])
    async with client(account["proxy"]) as c:
        try:
            r = await c.get(f"{API}/channels/{channel_id}", headers=headers(token))
        except httpx.HTTPError:
            return False, "network"
        if r.status_code == 403:
            return False, "no channel access"
        if r.status_code == 404:
            return False, "channel missing"
        if r.status_code == 401:
            return False, "invalid token"
        if r.status_code != 200:
            return False, f"http {r.status_code}"
        data = r.json()
        if data.get("guild_id") != guild_id:
            return False, "channel in another server"
        try:
            bits = int(str(data.get("permissions", "0")))
        except ValueError:
            bits = 0
        if bits and not bits & 0x400:
            return False, "cannot view channel"
        if bits and not bits & 0x800:
            return False, "cannot send messages"
        if bits and not bits & 0x8000:
            return False, "cannot use commands"
        return True, "ready"


async def probe_guild(account: dict, guild_id: str) -> tuple[bool, str]:
    token = open_(account["token_enc"])
    async with client(account["proxy"]) as c:
        try:
            r = await c.get(f"{API}/guilds/{guild_id}", headers=headers(token))
        except httpx.HTTPError:
            return False, "network"
        if r.status_code == 401:
            return False, "invalid token"
        if r.status_code == 404:
            return False, "not a member"
        if r.status_code != 200:
            return False, f"http {r.status_code}"
        return True, "member"


async def identity(token: str) -> dict:
    async with client() as c:
        r = await c.get(f"{API}/users/@me", headers=headers(token))
        if r.status_code == 401:
            raise ValueError("Invalid token")
        r.raise_for_status()
        d = r.json()
        return {"id": d["id"], "username": d.get("username"), "avatar": d.get("avatar")}