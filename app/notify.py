import logging, os
import httpx

from .db import db, now

API = "https://discord.com/api/v10"


def _h() -> dict[str, str]:
    return {"authorization": f"Bot {os.environ['BOT_TOKEN']}", "content-type": "application/json"}


async def _dm(user_id: str, body: str) -> bool:
    if not os.getenv("BOT_TOKEN"):
        return False
    try:
        async with httpx.AsyncClient(timeout=15) as c:
            r = await c.post(f"{API}/users/@me/channels", headers=_h(), json={"recipient_id": user_id})
            if r.status_code != 200:
                return False
            s = await c.post(f"{API}/channels/{r.json()['id']}/messages", headers=_h(), json={"content": body[:1900]})
            return s.status_code in (200, 201)
    except httpx.HTTPError:
        return False


async def push(user_id: int, server_id: int | None, kind: str, body: str) -> None:
    with db() as c:
        prefs = c.execute("SELECT reminders FROM preferences WHERE user_id=?", (user_id,)).fetchone()
        discord = c.execute("SELECT discord_id FROM users WHERE id=?", (user_id,)).fetchone()
        nid = c.execute("INSERT INTO notifications(user_id,server_id,kind,body,created_at) VALUES(?,?,?,?,?) RETURNING id",
                        (user_id, server_id, kind, body, now())).fetchone()[0]
    if not prefs or not prefs["reminders"] or not discord or not discord["discord_id"]:
        return
    if await _dm(discord["discord_id"], body):
        with db() as c:
            c.execute("UPDATE notifications SET sent=1 WHERE id=?", (nid,))