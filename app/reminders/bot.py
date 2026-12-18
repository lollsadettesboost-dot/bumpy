import json
import os
import time

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey
from fastapi import APIRouter, HTTPException, Request

from .db import db
from .notify import configured

router = APIRouter()


def valid(signature: str, timestamp: str, body: bytes) -> bool:
    try:
        key = bytes.fromhex(os.getenv("BOT_PUBLIC_KEY", ""))
        if abs(time.time() - int(timestamp)) > 300:
            return False
        Ed25519PublicKey.from_public_bytes(key).verify(bytes.fromhex(signature), timestamp.encode() + body)
        return True
    except (ValueError, InvalidSignature):
        return False


@router.post("/discord/interactions")
async def receive(request: Request):
    raw = await request.body()
    if not valid(request.headers.get("x-signature-ed25519", ""), request.headers.get("x-signature-timestamp", ""), raw):
        raise HTTPException(401, "Invalid Discord signature")
    try:
        body = json.loads(raw)
    except ValueError:
        raise HTTPException(400, "Invalid interaction") from None
    if not isinstance(body, dict):
        raise HTTPException(400, "Invalid interaction")
    if body.get("type") == 1:
        return {"type": 1}
    return await interaction(body)


async def interaction(body: dict):
    command = (body.get("data") or {}).get("name")
    if body.get("type") != 2 or command not in {"status", "health"}:
        raise HTTPException(400, "Unsupported interaction")
    user = ((body.get("member") or {}).get("user") or {}).get("id")
    with db() as c:
        rows = c.execute(
            """SELECT s.listing,s.state,s.due_at FROM schedules s JOIN users u ON u.id=s.user_id
            WHERE s.guild_id=? AND u.discord_id=? ORDER BY s.id LIMIT 10""",
            (body.get("guild_id"), user),
        ).fetchall()
    if not rows:
        content = "You have no Bumpy reminders for this server."
    elif command == "health":
        content = "Official bot delivery is configured." if configured() else "Official bot delivery is unavailable."
    else:
        content = "\n".join(
            f"{r['listing']}: {r['state']}" + (f" · <t:{r['due_at']}:R>" if r["due_at"] else "")
            for r in rows
        )
    return {"type": 4, "data": {"content": content, "flags": 64, "allowed_mentions": {"parse": []}}}


def register_commands() -> None:
    import httpx
    from dotenv import load_dotenv
    from .notify import API

    load_dotenv()
    token = os.getenv("BOT_TOKEN")
    app_id = os.getenv("BOT_APP_ID", "")
    if not token or not app_id.isascii() or not app_id.isdigit():
        raise SystemExit("Configure BOT_TOKEN and BOT_APP_ID before registering commands.")
    with httpx.Client(base_url=API, timeout=10, headers={"Authorization": "Bot " + token}) as client:
        for name, description in (
            ("status", "Show your Bumpy reminders for this server"),
            ("health", "Show whether Bumpy reminder delivery is configured"),
        ):
            response = client.post(f"applications/{app_id}/commands", json={
                "name": name, "description": description, "type": 1,
            })
            if not response.is_success:
                raise SystemExit(f"Discord did not register /{name}: HTTP {response.status_code}")
            print(f"Registered /{name}")


if __name__ == "__main__":
    register_commands()
