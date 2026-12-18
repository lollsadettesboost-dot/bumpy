import os

from .db import db, now


def window() -> int:
    return int(os.getenv("SPACING_WINDOW", "7200"))


def assign(group: str, user_id: int) -> None:
    with db() as c:
        rows = c.execute(
            "SELECT id,next_bump FROM servers WHERE user_id=? AND group_name=? AND state='running' ORDER BY id",
            (user_id, group)).fetchall()
        if len(rows) < 2:
            return
        step = window() // len(rows)
        base = now()
        for index, row in enumerate(rows):
            target = base + index * step
            if row["next_bump"] is None or row["next_bump"] < target:
                c.execute("UPDATE servers SET next_bump=? WHERE id=?", (target, row["id"]))