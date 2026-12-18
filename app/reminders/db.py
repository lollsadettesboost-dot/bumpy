import os
import sqlite3
import time
from contextlib import contextmanager
from pathlib import Path


def now() -> int:
    return int(time.time())


@contextmanager
def db():
    path = Path(os.getenv("REMINDERS_DB_PATH") or Path(os.getenv("DB_PATH", "data/bumpy.db")).with_name("reminders.db"))
    path.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(path, timeout=5)
    connection.row_factory = sqlite3.Row
    try:
        connection.execute("PRAGMA foreign_keys = ON")
        with connection:
            connection.execute("BEGIN IMMEDIATE")
            yield connection
    finally:
        connection.close()


def init() -> None:
    with db() as c:
        version = c.execute("PRAGMA user_version").fetchone()[0]
        if version not in (0, 3) or (version == 0 and c.execute(
            "SELECT 1 FROM sqlite_master WHERE type='table' LIMIT 1"
        ).fetchone()):
            raise RuntimeError("Set DB_PATH to a separate file for Bumpy reminders. Existing data was preserved.")
        for statement in (
            """CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY, discord_id TEXT NOT NULL UNIQUE,
                username TEXT NOT NULL, guilds TEXT NOT NULL, created_at INTEGER NOT NULL
            )""",
            """CREATE TABLE IF NOT EXISTS oauth_states (
                state TEXT PRIMARY KEY, purpose TEXT, created_at INTEGER
            )""",
            """CREATE TABLE IF NOT EXISTS sessions (
                sid TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id),
                created_at INTEGER NOT NULL
            )""",
            """CREATE TABLE IF NOT EXISTS schedules (
                id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id),
                guild_id TEXT NOT NULL, guild_name TEXT NOT NULL, listing TEXT NOT NULL,
                interval_minutes INTEGER NOT NULL, state TEXT NOT NULL DEFAULT 'paused',
                due_at INTEGER, last_bump INTEGER, retries INTEGER NOT NULL DEFAULT 0,
                UNIQUE(user_id,guild_id,listing)
            )""",
            """CREATE TABLE IF NOT EXISTS activity (
                id INTEGER PRIMARY KEY, schedule_id INTEGER NOT NULL REFERENCES schedules(id) ON DELETE CASCADE,
                ts INTEGER NOT NULL, result TEXT NOT NULL, message_id TEXT
            )""",
            "CREATE INDEX IF NOT EXISTS schedule_due ON schedules(state,due_at)",
            "CREATE INDEX IF NOT EXISTS activity_schedule ON activity(schedule_id,id)",
            "PRAGMA user_version=3",
        ):
            c.execute(statement)
        # A request interrupted after it reached Discord may already have sent a DM.
        for row in c.execute("SELECT id FROM schedules WHERE state='sending'").fetchall():
            c.execute("INSERT INTO activity(schedule_id,ts,result) VALUES(?,?,'Delivery uncertain')", (row["id"], now()))
        c.execute("UPDATE schedules SET state='attention',due_at=NULL WHERE state='sending'")
