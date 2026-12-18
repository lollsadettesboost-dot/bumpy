import logging, os
from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey
from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse

from .db import db

router = APIRouter()
API = "https://discord.com/api/v10"

COMMANDS = [
    {"name": "status", "description": "Show the bump schedule for this server", "type": 1},
    {"name": "health", "description": "Run an account and permission check", "type": 1},
]


def valid(sig: str, ts: str, body: bytes) -> bool:
    key = os.getenv("BOT_PUBLIC_KEY", "")
    if not key:
        return True
    try:
        Ed25519PublicKey.from_public_bytes(bytes.fromhex(key)).verify(bytes.fromhex(sig), ts.encode() + body)
        return True
    except (InvalidSignature, ValueError):
        return False


async def interaction(body: dict) -> dict:
    guild = body.get("guild_id")
    with db() as c:
        server = c.execute("SELECT * FROM servers WHERE guild_id=?", (guild,)).fetchone()
    if not server:
        return {"type": 4, "data": {"content": "No Bumpy slot on this server.", "flags": 64}}
    if body.get("data", {}).get("name") == "health":
        from . import health
        status, detail = await health.check(dict(server))
        return {"type": 4, "data": {"content": f"Health: {status} · {detail}", "flags": 64}}
    nxt = server["next_bump"]
    return {"type": 4, "data": {"content": f"State: {server['state']}" + (f" · next <t:{nxt}:R>" if nxt else ""), "flags": 64}}


@router.post("/discord/interactions")
async def receive(request: Request) -> JSONResponse:
    raw = await request.body()
    if not valid(request.headers.get("x-signature-ed25519", ""), request.headers.get("x-signature-timestamp", ""), raw):
        return JSONResponse({"error": "bad signature"}, 401)
    body = await request.json()
    if body.get("type") == 1:
        return JSONResponse({"type": 1})
    return JSONResponse(await interaction(body))


async def register_commands() -> None:
    if not (os.getenv("BOT_TOKEN") and os.getenv("BOT_APP_ID")):
        return
    import httpx
    async with httpx.AsyncClient(timeout=20) as c:
        r = await c.put(f"{API}/applications/{os.environ['BOT_APP_ID']}/commands",
                        headers={"authorization": f"Bot {os.environ['BOT_TOKEN']}", "content-type": "application/json"},
                        json=COMMANDS)
        logging.info("[bot] commands: %s", r.status_code)