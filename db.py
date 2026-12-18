import os, sqlite3, threading, time
from contextlib import contextmanager
from pathlib import Path
from typing import Iterator

lock = threading.RLock()


def now() -> int:
    return int(time.time())


@contextmanager
def db() -> Iterator[sqlite3.Connection]:
    path = Path(os.getenv("DB_PATH", "data/bumpy.db"))
    with lock:
        if not path.parent.exists():
            path.parent.mkdir(parents=True, exist_ok=True)
        c = sqlite3.connect(path)
        try:
            c.row_factory = sqlite3.Row
            c.execute("pragma busy_timeout=5000")
            c.execute("pragma foreign_keys=ON")
            with c:
                c.execute("BEGIN IMMEDIATE")
                yield c
        finally:
            c.close()


SCHEMA_VERSION = 1


def migrate() -> None:
    with db() as c:
        version = c.execute("PRAGMA user_version").fetchone()[0]
        if version > SCHEMA_VERSION:
            raise RuntimeError("Database was created by a newer version of Shift")
        if version < 1:
            columns = {row["name"] for row in c.execute("PRAGMA table_info(servers)")}
            if "channel_id" not in columns:
                c.execute(
                    "ALTER TABLE servers ADD COLUMN channel_id TEXT NOT NULL DEFAULT ''"
                )
            c.execute(
                "CREATE TABLE IF NOT EXISTS login_attempts (client TEXT, username TEXT, ts INTEGER)"
            )
            c.execute(
                "CREATE INDEX IF NOT EXISTS login_window ON login_attempts(client, username, ts)"
            )
            c.execute("CREATE INDEX IF NOT EXISTS login_expiry ON login_attempts(ts)")
            c.execute("PRAGMA user_version=1")


def init() -> None:
    with db() as c:
        c.commit()
        c.execute("pragma journal_mode=WAL")
        c.executescript("""
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,discord_id TEXT UNIQUE,username TEXT UNIQUE,pw_hash TEXT,guilds TEXT DEFAULT '[]',created_at INTEGER);
CREATE TABLE IF NOT EXISTS sessions(sid TEXT PRIMARY KEY,user_id INTEGER REFERENCES users,created_at INTEGER);
CREATE TABLE IF NOT EXISTS oauth_states(state TEXT PRIMARY KEY,purpose TEXT,created_at INTEGER);
CREATE TABLE IF NOT EXISTS accounts(id INTEGER PRIMARY KEY AUTOINCREMENT,user_id INTEGER REFERENCES users,label TEXT,enabled INTEGER DEFAULT 1,fails INTEGER DEFAULT 0,created_at INTEGER, UNIQUE(user_id,label));
CREATE TABLE IF NOT EXISTS servers(id INTEGER PRIMARY KEY AUTOINCREMENT,user_id INTEGER REFERENCES users,guild_id TEXT,guild_name TEXT,bot_name TEXT,channel_name TEXT,state TEXT DEFAULT 'paused',next_bump INTEGER,last_bump INTEGER,last_result TEXT DEFAULT 'Ready',group_name TEXT,created_at INTEGER, UNIQUE(user_id,guild_id));
CREATE TABLE IF NOT EXISTS bumps(id INTEGER PRIMARY KEY,server_id INTEGER REFERENCES servers ON DELETE CASCADE,account_id INTEGER REFERENCES accounts ON DELETE SET NULL,ts INTEGER,ok INTEGER,detail TEXT);
CREATE TABLE IF NOT EXISTS preferences(user_id INTEGER PRIMARY KEY REFERENCES users, name TEXT DEFAULT '', email TEXT DEFAULT '', reminders INTEGER DEFAULT 0, extra INTEGER DEFAULT 0, slots INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS viewers(owner INTEGER REFERENCES users, member INTEGER REFERENCES users, PRIMARY KEY(owner, member));
CREATE TABLE IF NOT EXISTS simulation_options(
 server_id INTEGER PRIMARY KEY REFERENCES servers ON DELETE CASCADE,
 queued INTEGER DEFAULT 0, cycle INTEGER DEFAULT 0, position INTEGER DEFAULT 0
);
CREATE INDEX IF NOT EXISTS due ON servers(state,next_bump);
CREATE INDEX IF NOT EXISTS history ON bumps(server_id,ts);
""")
    migrate()
