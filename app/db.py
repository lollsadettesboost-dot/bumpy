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


SCHEMA_VERSION = 2


def _add(c: sqlite3.Connection, table: str, column: str, decl: str) -> None:
    names = {r["name"] for r in c.execute(f"PRAGMA table_info({table})")}
    if column not in names:
        c.execute(f"ALTER TABLE {table} ADD COLUMN {column} {decl}")


def migrate() -> None:
    with db() as c:
        version = c.execute("PRAGMA user_version").fetchone()[0]
        if version > SCHEMA_VERSION:
            raise RuntimeError("Database was created by a newer version of Bumpy")
        if version < 1:
            _add(c, "servers", "channel_id", "TEXT NOT NULL DEFAULT ''")
            c.execute("CREATE TABLE IF NOT EXISTS login_attempts (client TEXT, username TEXT, ts INTEGER)")
            c.execute("CREATE INDEX IF NOT EXISTS login_window ON login_attempts(client, username, ts)")
            c.execute("CREATE INDEX IF NOT EXISTS login_expiry ON login_attempts(ts)")
            c.execute("PRAGMA user_version=1")
        if version < 2:
            for col, decl in [
                ("token_enc", "TEXT"), ("discord_user_id", "TEXT"), ("discord_username", "TEXT"),
                ("avatar", "TEXT"), ("status", "TEXT NOT NULL DEFAULT 'ready'"), ("last_used", "INTEGER"),
                ("cooldown_until", "INTEGER"), ("invite_state", "TEXT NOT NULL DEFAULT 'absent'"),
                ("proxy", "TEXT"), ("consecutive_fails", "INTEGER NOT NULL DEFAULT 0"), ("last_error", "TEXT"),
            ]:
                _add(c, "accounts", col, decl)
            for col, decl in [
                ("app_id", "TEXT"), ("command_id", "TEXT"), ("command_version", "TEXT"),
                ("extra_min", "INTEGER NOT NULL DEFAULT 62"), ("extra_max", "INTEGER NOT NULL DEFAULT 300"),
                ("last_channel_change", "INTEGER"), ("health_status", "TEXT NOT NULL DEFAULT 'unknown'"),
                ("health_detail", "TEXT"), ("last_check", "INTEGER"), ("confirmed_at", "INTEGER"),
                ("failure_count", "INTEGER NOT NULL DEFAULT 0"), ("in_flight", "INTEGER NOT NULL DEFAULT 0"),
                ("subscription_id", "INTEGER"), ("setup_state", "TEXT NOT NULL DEFAULT 'install'"),
                ("bot_present", "INTEGER NOT NULL DEFAULT 0"), ("setup_detail", "TEXT"),
                ("invite_code", "TEXT"), ("verification_level", "INTEGER"),
            ]:
                _add(c, "servers", col, decl)
            c.execute("ALTER TABLE bumps RENAME TO bumps_old")
            c.execute(
                """CREATE TABLE bumps(
                id INTEGER PRIMARY KEY, server_id INTEGER REFERENCES servers ON DELETE CASCADE,
                account_id INTEGER REFERENCES accounts ON DELETE SET NULL, ts INTEGER, ok INTEGER,
                detail TEXT, message_id TEXT, raw TEXT, reason TEXT, latency_ms INTEGER,
                sent_at INTEGER, confirmed_at INTEGER)"""
            )
            c.execute("INSERT INTO bumps(id,server_id,account_id,ts,ok,detail) "
                      "SELECT id,server_id,account_id,ts,ok,detail FROM bumps_old")
            c.execute("DROP TABLE bumps_old")
            c.execute("CREATE INDEX IF NOT EXISTS history ON bumps(server_id,ts)")
            c.executescript(
                """
CREATE TABLE IF NOT EXISTS command_cache(app_id TEXT PRIMARY KEY,command_id TEXT,version TEXT,name TEXT,fetched_at INTEGER);
CREATE TABLE IF NOT EXISTS subscriptions(id INTEGER PRIMARY KEY,user_id INTEGER REFERENCES users,slots INTEGER NOT NULL,kind TEXT NOT NULL DEFAULT 'monthly',status TEXT NOT NULL DEFAULT 'pending',provider TEXT,provider_ref TEXT,amount_cents INTEGER,currency TEXT DEFAULT 'usd',current_period_end INTEGER,trial_ends INTEGER,created_at INTEGER);
CREATE TABLE IF NOT EXISTS payments(id INTEGER PRIMARY KEY,subscription_id INTEGER REFERENCES subscriptions,provider TEXT,provider_ref TEXT,amount_cents INTEGER,status TEXT NOT NULL DEFAULT 'pending',created_at INTEGER,settled_at INTEGER);
CREATE TABLE IF NOT EXISTS waitlist(id INTEGER PRIMARY KEY,email TEXT UNIQUE,created_at INTEGER);
CREATE TABLE IF NOT EXISTS notifications(id INTEGER PRIMARY KEY,user_id INTEGER,server_id INTEGER,kind TEXT,body TEXT,sent INTEGER NOT NULL DEFAULT 0,created_at INTEGER);
CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY,user_id INTEGER,server_id INTEGER,action TEXT,detail TEXT,ts INTEGER);
CREATE TABLE IF NOT EXISTS counters(key TEXT PRIMARY KEY,value INTEGER NOT NULL DEFAULT 0);
"""
            )
            c.execute("PRAGMA user_version=2")


def init() -> None:
    with db() as c:
        version = c.execute("PRAGMA user_version").fetchone()[0]
        if version > SCHEMA_VERSION:
            raise RuntimeError("Database was created by a newer version of Bumpy; use a separate DB_PATH")
        c.commit()
        c.execute("pragma journal_mode=WAL")
        c.executescript(
            """
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,discord_id TEXT UNIQUE,username TEXT UNIQUE,pw_hash TEXT,guilds TEXT DEFAULT '[]',created_at INTEGER);
CREATE TABLE IF NOT EXISTS sessions(sid TEXT PRIMARY KEY,user_id INTEGER REFERENCES users,created_at INTEGER);
CREATE TABLE IF NOT EXISTS oauth_states(state TEXT PRIMARY KEY,purpose TEXT,created_at INTEGER);
CREATE TABLE IF NOT EXISTS accounts(id INTEGER PRIMARY KEY AUTOINCREMENT,user_id INTEGER REFERENCES users,label TEXT,enabled INTEGER DEFAULT 1,fails INTEGER DEFAULT 0,created_at INTEGER, UNIQUE(user_id,label));
CREATE TABLE IF NOT EXISTS servers(id INTEGER PRIMARY KEY AUTOINCREMENT,user_id INTEGER REFERENCES users,guild_id TEXT,guild_name TEXT,bot_name TEXT,channel_name TEXT,state TEXT DEFAULT 'paused',next_bump INTEGER,last_bump INTEGER,last_result TEXT DEFAULT 'Ready',group_name TEXT,created_at INTEGER, UNIQUE(user_id,guild_id));
CREATE TABLE IF NOT EXISTS bumps(id INTEGER PRIMARY KEY,server_id INTEGER REFERENCES servers ON DELETE CASCADE,account_id INTEGER REFERENCES accounts ON DELETE SET NULL,ts INTEGER,ok INTEGER,detail TEXT);
CREATE TABLE IF NOT EXISTS preferences(user_id INTEGER PRIMARY KEY REFERENCES users, name TEXT DEFAULT '', email TEXT DEFAULT '', reminders INTEGER DEFAULT 0, extra INTEGER DEFAULT 0, slots INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS viewers(owner INTEGER REFERENCES users, member INTEGER REFERENCES users, PRIMARY KEY(owner, member));
CREATE TABLE IF NOT EXISTS simulation_options(server_id INTEGER PRIMARY KEY REFERENCES servers ON DELETE CASCADE,queued INTEGER DEFAULT 0, cycle INTEGER DEFAULT 0, position INTEGER DEFAULT 0);
"""
        )
        c.execute("CREATE INDEX IF NOT EXISTS due ON servers(state,next_bump)")
    migrate()


def counter(key: str, by: int = 1) -> int:
    with db() as c:
        c.execute("INSERT INTO counters(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=value+?", (key, by, by))
        return c.execute("SELECT value FROM counters WHERE key=?", (key,)).fetchone()[0]


def read_counter(key: str) -> int:
    with db() as c:
        row = c.execute("SELECT value FROM counters WHERE key=?", (key,)).fetchone()
        return row[0] if row else 0