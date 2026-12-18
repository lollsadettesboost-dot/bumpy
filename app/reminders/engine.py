import json
import logging
import threading
import time
from dataclasses import dataclass, field

from . import notify
from .db import db, now


def tick() -> None:
    with db() as c:
        pending = c.execute(
            """SELECT s.*, u.discord_id, u.guilds FROM schedules s JOIN users u ON u.id=s.user_id
            WHERE s.state='running' AND s.due_at<=? ORDER BY s.due_at,s.id LIMIT 1""", (now(),)
        ).fetchone()
        if pending is None or not notify.configured():
            return
        c.execute("UPDATE schedules SET state='sending' WHERE id=?", (pending["id"],))

    if pending["guild_id"] in {g["id"] for g in json.loads(pending["guilds"])}:
        delivery = notify.send_reminder(pending["discord_id"], pending["listing"], pending["guild_name"])
    else:
        delivery = notify.Delivery("Server is no longer in the owner's manageable Discord servers")

    with db() as c:
        c.execute(
            "INSERT INTO activity(schedule_id,ts,result,message_id) VALUES(?,?,?,?)",
            (pending["id"], now(), delivery.result, delivery.message_id),
        )
        if delivery.retry_after and pending["retries"] < 3:
            c.execute(
                "UPDATE schedules SET state='running',due_at=?,retries=retries+1 WHERE id=?",
                (now() + delivery.retry_after, pending["id"]),
            )
        else:
            c.execute(
                "UPDATE schedules SET state=?,due_at=NULL WHERE id=?",
                ("awaiting" if delivery.message_id else "attention", pending["id"]),
            )


@dataclass
class Worker:
    stopped: threading.Event = field(default_factory=threading.Event)
    last_tick: float = field(default_factory=time.monotonic)

    def run(self) -> None:
        while not self.stopped.is_set():
            try:
                tick()
                self.last_tick = time.monotonic()
            except Exception:
                logging.exception("Reminder worker failed")
            self.stopped.wait(2)
