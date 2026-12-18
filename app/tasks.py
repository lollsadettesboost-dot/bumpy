import logging

from . import notify
from .db import db, now

_last: dict[str, float] = {}


def due(key: str, interval: int) -> bool:
    if now() - _last.get(key, 0) < interval:
        return False
    _last[key] = now()
    return True


async def run_due() -> None:
    if due("expiry", 300):
        await expire_trials()
    if due("cleanup", 3600):
        cleanup()
    if due("renewal", 3600):
        await renewals()


async def expire_trials() -> None:
    with db() as c:
        rows = [dict(r) for r in c.execute("SELECT * FROM subscriptions WHERE status='trial' AND trial_ends<=?", (now(),))]
        for row in rows:
            c.execute("UPDATE subscriptions SET status='expired' WHERE id=?", (row["id"],))
            c.execute("UPDATE servers SET state='paused',last_result='trial ended' WHERE subscription_id=? AND state!='paused'", (row["id"],))
    for row in rows:
        await notify.push(row["user_id"], None, "billing", "Your trial ended. Choose a plan to resume bumping.")


async def renewals() -> None:
    with db() as c:
        rows = [dict(r) for r in c.execute(
            "SELECT * FROM subscriptions WHERE status='active' AND kind='monthly' AND current_period_end<=?", (now(),))]
        for row in rows:
            c.execute("UPDATE subscriptions SET current_period_end=? WHERE id=?", (now() + 2592000, row["id"]))


def cleanup() -> None:
    with db() as c:
        c.execute("DELETE FROM sessions WHERE created_at<=?", (now() - 604800,))
        c.execute("DELETE FROM login_attempts WHERE ts<=?", (now() - 3600,))
        c.execute("DELETE FROM oauth_states WHERE created_at<=?", (now() - 600,))
        c.execute("DELETE FROM notifications WHERE created_at<=?", (now() - 2592000,))
        c.execute("DELETE FROM command_cache WHERE fetched_at<=?", (now() - 86400,))