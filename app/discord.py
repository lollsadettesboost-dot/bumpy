import os, json, secrets, logging
from urllib.parse import urlencode
import httpx
from fastapi import HTTPException, Request
from fastapi.responses import RedirectResponse

from .db import db, now

ADMIN_OR_MANAGE = 0x8 | 0x20


def base() -> str:
    return os.getenv("PUBLIC_URL", "http://localhost:8080").rstrip("/")


def redirect() -> str:
    return base() + os.getenv("OAUTH_REDIRECT", "/auth/discord/callback")


def configured() -> bool:
    return bool(os.getenv("DISCORD_CLIENT_ID") and os.getenv("DISCORD_CLIENT_SECRET"))


def start() -> RedirectResponse:
    if not configured():
        raise HTTPException(503, "Configure Discord OAuth first")
    state = secrets.token_urlsafe(32)
    with db() as c:
        c.execute("DELETE FROM oauth_states WHERE created_at<=?", (now() - 600,))
        c.execute("INSERT INTO oauth_states VALUES(?,'login',?)", (state, now()))
    params = dict(client_id=os.environ["DISCORD_CLIENT_ID"], scope="identify guilds",
                  response_type="code", redirect_uri=redirect(), state=state)
    res = RedirectResponse("https://discord.com/oauth2/authorize?" + urlencode(params))
    res.set_cookie("oauth", state, httponly=True, secure=base().startswith("https:"), max_age=600, samesite="lax")
    return res


def identity(request: Request, state: str, code: str) -> tuple[str, str]:
    if not state or state != request.cookies.get("oauth"):
        raise HTTPException(400, "Invalid state")
    with db() as c:
        row = c.execute("DELETE FROM oauth_states WHERE state=? AND purpose='login' RETURNING created_at", (state,)).fetchone()
    if not row or row[0] <= now() - 600 or not code:
        raise HTTPException(400, "Restart Discord sign-in")
    try:
        with httpx.Client(base_url="https://discord.com/api/v10/", timeout=20) as client:
            token = client.post("oauth2/token", data=dict(
                client_id=os.environ["DISCORD_CLIENT_ID"], client_secret=os.environ["DISCORD_CLIENT_SECRET"],
                grant_type="authorization_code", code=code, redirect_uri=redirect(),
            )).raise_for_status().json()["access_token"]
            client.headers["Authorization"] = "Bearer " + token
            uid = client.get("users/@me").raise_for_status().json()["id"]
            guilds = client.get("users/@me/guilds").raise_for_status().json()
            return uid, json.dumps([dict(id=g["id"], name=g["name"]) for g in guilds
                                    if g.get("owner") or int(g["permissions"]) & ADMIN_OR_MANAGE])
    except (httpx.HTTPError, KeyError, ValueError, TypeError):
        logging.warning("[oauth] Discord sign-in failed")
        raise HTTPException(502, "Discord unavailable") from None


def resolve_invite(code: str) -> dict:
    with httpx.Client(timeout=15) as c:
        r = c.get(f"https://discord.com/api/v10/invites/{code}?with_counts=true")
    if r.status_code == 404:
        raise HTTPException(404, "Invite is invalid or expired")
    if r.status_code != 200:
        raise HTTPException(502, "Discord unavailable")
    g = r.json().get("guild") or {}
    return {"guild_id": g.get("id", ""), "guild_name": g.get("name", ""), "icon": g.get("icon"),
            "members": r.json().get("approximate_member_count", 0)}