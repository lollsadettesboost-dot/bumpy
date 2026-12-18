import os
from dataclasses import dataclass

import httpx

API = "https://discord.com/api/v10/"


def configured() -> bool:
    return bool(os.getenv("BOT_TOKEN"))


@dataclass(frozen=True)
class Delivery:
    result: str
    message_id: str | None = None
    retry_after: int | None = None


def response_error(response: httpx.Response) -> Delivery:
    if response.status_code == 429:
        try:
            delay = max(1, int(float(response.headers.get("Retry-After", "60"))) + 1)
        except (ValueError, OverflowError):
            delay = 60
        return Delivery("Discord asked to retry later", retry_after=delay)
    if response.status_code in (401, 403, 404):
        return Delivery("Discord refused the DM; check the bot connection and DM settings")
    return Delivery("Discord delivery could not be confirmed")


def send_reminder(discord_id: str, listing: str, guild_name: str) -> Delivery:
    token = os.getenv("BOT_TOKEN")
    if not token:
        return Delivery("Official Discord bot is not configured")
    with httpx.Client(base_url=API, timeout=8, headers={"Authorization": "Bot " + token}) as client:
        try:
            channel = client.post("users/@me/channels", json={"recipient_id": discord_id})
            if channel.is_error:
                return response_error(channel)
            channel_id = channel.json()["id"]
            message = client.post(f"channels/{channel_id}/messages", json={
                "content": f"Bump reminder for {guild_name} ({listing}). Open Discord and bump the server manually.",
                "allowed_mentions": {"parse": []},
            })
            if message.is_error:
                return response_error(message)
            return Delivery("Reminder delivered", str(message.json()["id"]))
        except (httpx.HTTPError, ValueError, KeyError, TypeError):
            return Delivery("Discord delivery could not be confirmed")
