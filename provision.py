import asyncio, os
import httpx

from .db import db, now
from .executor import API, client, headers
from .vault import open_

MANAGE_CHANNELS = 0x10
MANAGE_ROLES = 0x10000000
CREATE_INVITE = 0x1
VIEW_CHANNEL = 0x400
SEND_MESSAGES = 0x800
EMBED_LINKS = 0x4000
USE_COMMANDS = 0x8000

ACCOUNT_ALLOW = VIEW_CHANNEL | SEND_MESSAGES | EMBED_LINKS | USE_COMMANDS
BOT_ALLOW = MANAGE_CHANNELS | MANAGE_ROLES | CREATE_INVITE | VIEW_CHANNEL | SEND_MESSAGES | EMBED_LINKS

_bot: str | None = None


def bot_headers() -> dict[str, str]:
    return {"authorization": f"Bot {os.environ['BOT_TOKEN']}", "content-type": "application/json"}


def install_url(guild_id: str) -> str:
    perms = CREATE_INVITE | MANAGE_CHANNELS | MANAGE_ROLES | VIEW_CHANNEL | SEND_MESSAGES | EMBED_LINKS | USE_COMMANDS
    return ("https://discord.com/oauth2/authorize?client_id=" + os.environ["BOT_APP_ID"]
            + "&scope=bot%20applications.commands&permissions=" + str(perms)
            + "&guild_id=" + guild_id + "&disable_guild_select=true")


async def bot_id() -> str:
    global _bot
    if _bot:
        return _bot
    async with client() as c:
        r = await c.get(f"{API}/users/@me", headers=bot_headers())
        r.raise_for_status()
        _bot = r.json()["id"]
    return _bot


async def bot_permissions(guild_id: str) -> int | None:
    async with client() as c:
        try:
            me = await bot_id()
        except httpx.HTTPError:
            return None
        r = await c.get(f"{API}/guilds/{guild_id}/members/{me}", headers=bot_headers())
        if r.status_code != 200:
            return None
        return int(r.json().get("permissions", "0") or 0)


async def guild_meta(guild_id: str) -> dict:
    async with client() as c:
        r = await c.get(f"{API}/guilds/{guild_id}", headers=bot_headers())
        return r.json() if r.status_code == 200 else {}


async def ensure_bot(server: dict) -> tuple[str, str]:
    perms = await bot_permissions(server["guild_id"])
    if perms is None:
        return "install", "bot not in server"
    if perms & 0x8:
        return "ready", "administrator"
    need = MANAGE_CHANNELS | CREATE_INVITE | VIEW_CHANNEL
    if perms & need != need:
        return "permissions", f"missing bits {need & ~perms:#x}"
    return "ready", "ok"


async def create_channel(guild_id: str, name: str) -> str | None:
    async with client() as c:
        r = await c.post(f"{API}/guilds/{guild_id}/channels", headers=bot_headers(),
                         json={"name": name, "type": 0, "topic": "Automated bumps"})
        return r.json()["id"] if r.status_code in (200, 201) else None


async def overwrite(channel_id: str, target: str, allow: int) -> tuple[bool, str]:
    async with client() as c:
        r = await c.put(f"{API}/channels/{channel_id}/permissions/{target}", headers=bot_headers(),
                        json={"type": 1, "allow": str(allow), "deny": "0"})
        if r.status_code in (200, 204):
            return True, "granted"
        if r.status_code == 403:
            return False, "bot cannot manage overwrites"
        return False, f"http {r.status_code}"


async def mint_invite(channel_id: str) -> str | None:
    async with client() as c:
        r = await c.post(f"{API}/channels/{channel_id}/invites", headers=bot_headers(),
                         json={"max_age": 0, "max_uses": 0, "unique": True})
        return r.json()["code"] if r.status_code in (200, 201) else None


async def join(account: dict, code: str) -> tuple[bool, str]:
    token = open_(account["token_enc"])
    async with client(account["proxy"]) as c:
        try:
            r = await c.post(f"{API}/invites/{code}", headers=headers(token))
        except httpx.HTTPError:
            return False, "network"
        if r.status_code in (200, 204):
            return True, "joined"
        if r.status_code == 429:
            await asyncio.sleep(float(r.headers.get("retry-after", "10")))
            return False, "rate limited"
        if r.status_code == 403:
            return False, "verification gate"
        return False, f"http {r.status_code}"


async def member_state(guild_id: str, user_id: str) -> str:
    async with client() as c:
        r = await c.get(f"{API}/guilds/{guild_id}/members/{user_id}", headers=bot_headers())
        if r.status_code == 404:
            return "absent"
        if r.status_code != 200:
            return "unknown"
        return "pending" if r.json().get("pending") else "present"


async def setup(server: dict) -> dict:
    def save(state: str, detail: str, **extra) -> None:
        with db() as c:
            sets = "setup_state=?,setup_detail=?" + "".join(f",{k}=?" for k in extra)
            c.execute(f"UPDATE servers SET {sets} WHERE id=?", (state, detail, *extra.values(), server["id"]))

    state, detail = await ensure_bot(server)
    if state != "ready":
        save(state, detail, bot_present=0)
        return {"state": state, "detail": detail, "install_url": install_url(server["guild_id"])}

    meta = await guild_meta(server["guild_id"])
    level = int(meta.get("verification_level", 0) or 0)
    gate = "MEMBER_VERIFICATION_GATE_ENABLED" in meta.get("features", [])
    save("channel", "bot ready", bot_present=1, verification_level=level)

    channel = server.get("channel_id")
    if not channel:
        channel = await create_channel(server["guild_id"], server.get("channel_name") or "bump")
        if not channel:
            save("permissions", "cannot create channel")
            return {"state": "permissions", "detail": "bot cannot create a channel"}
        save("channel", "channel created", channel_id=channel)

    ok, why = await overwrite(channel, await bot_id(), BOT_ALLOW)
    if not ok:
        save("permissions", why)
        return {"state": "permissions", "detail": why}

    code = server.get("invite_code") or await mint_invite(channel)
    if not code:
        save("permissions", "cannot mint invite")
        return {"state": "permissions", "detail": "bot cannot create an invite"}
    save("joining", "invite ready", invite_code=code)

    with db() as c:
        accounts = [dict(r) for r in c.execute(
            "SELECT * FROM accounts WHERE user_id=? AND enabled=1 AND token_enc IS NOT NULL ORDER BY id",
            (server["user_id"],))]

    problems, ready = [], 0
    for account in accounts:
        uid = account.get("discord_user_id")
        if not uid:
            problems.append(f"{account['label']}: no token")
            continue
        granted, gdetail = await overwrite(channel, uid, ACCOUNT_ALLOW)
        if not granted:
            problems.append(f"{account['label']}: {gdetail}")
        current = await member_state(server["guild_id"], uid)
        if current == "absent":
            joined, jdetail = await join(account, code)
            if not joined:
                problems.append(f"{account['label']}: {jdetail}")
                with db() as c:
                    c.execute("UPDATE accounts SET invite_state='absent',last_error=? WHERE id=?", (jdetail, account["id"]))
                continue
            await asyncio.sleep(1.5)
            current = await member_state(server["guild_id"], uid)
        if current == "pending":
            problems.append(f"{account['label']}: screening")
            with db() as c:
                c.execute("UPDATE accounts SET invite_state='pending' WHERE id=?", (account["id"],))
            continue
        if current == "present":
            ready += 1
            with db() as c:
                c.execute("UPDATE accounts SET invite_state='present',status='ready' WHERE id=?", (account["id"],))

    need = 2 if server["bot_name"] == "DISBOARD" else 1
    notes = []
    if gate:
        notes.append("membership screening on")
    if level >= 2:
        notes.append(f"verification level {level}")
    detail = "; ".join(problems + notes)[:500] or f"{ready} account(s) ready"

    if ready < need:
        save("attention", detail)
        return {"state": "attention", "detail": detail}

    with db() as c:
        c.execute("UPDATE servers SET state='running',next_bump=?,setup_state='ready',setup_detail=? WHERE id=?",
                  (now() + 20, detail, server["id"]))
    return {"state": "ready", "detail": detail}