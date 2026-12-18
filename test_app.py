import os, tempfile, unittest
from pathlib import Path
from unittest.mock import patch

os.environ.setdefault("TOKEN_KEY", "3rZ1s0m2C0kZ0n4S1xQ0m7V0h8b9Y0p2L4w6T8u0A1c=")
os.environ.setdefault("PUBLIC_URL", "http://localhost:8080")

from fastapi.testclient import TestClient

from app import engine, executor, health, main
from app.db import db, init, now



def fake_guild(account, guild_id):
    async def run(*_):
        return True, "member"
    return run


async def ok_guild(account, guild_id):
    return True, "member"


async def ok_channel(account, guild_id, channel_id):
    return True, "ready"


async def ok_overwrite(channel_id, target, allow):
    return True, "granted"


class Base(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        environment = patch.dict(os.environ, {
            "DB_PATH": str(Path(tmp.name) / "test.db"),
            "REMINDERS_DB_PATH": str(Path(tmp.name) / "reminders.db"),
            "BOT_TOKEN": "", "BOT_APP_ID": "", "PUBLIC_URL": "http://testserver",
        })
        environment.start()
        self.addCleanup(environment.stop)
        for target, replacement in (
            ("app.health.probe_guild", ok_guild),
            ("app.health.probe_channel", ok_channel),
            ("app.executor.probe_channel", ok_channel),
            ("app.provision.overwrite", ok_overwrite),
        ):
            mocked = patch(target, replacement)
            mocked.start()
            self.addCleanup(mocked.stop)
        self.client = TestClient(main.app)
        self.client.__enter__()
        self.addCleanup(self.client.__exit__, None, None, None)
        self.client.post("/register", json={"username": "tester", "password": "password123"}).raise_for_status()
        with db() as c:
            uid = c.execute("SELECT id FROM users WHERE username='tester'").fetchone()[0]
            c.execute("INSERT INTO subscriptions(user_id,slots,kind,status,created_at) VALUES(?,5,'monthly','active',?)",
                      (uid, now()))
            c.execute("INSERT INTO accounts(user_id,label,token_enc,discord_user_id,status,invite_state,created_at) "
                      "VALUES(?, 'a1', 'x', '111', 'ready', 'present', ?)", (uid, now()))
            c.execute("INSERT INTO accounts(user_id,label,token_enc,discord_user_id,status,invite_state,created_at) "
                      "VALUES(?, 'a2', 'x', '222', 'ready', 'present', ?)", (uid, now()))

    def server(self):
        r = self.client.post("/api/servers", json={
            "guild_name": "G", "guild_id": "999", "channel_name": "bump",
            "bot_name": "DISBOARD", "group_name": ""})
        self.assertEqual(r.status_code, 200, r.text)
        return r.json()["id"]

    def test_healthz_live(self):
        self.assertTrue(self.client.get("/healthz").json()["live"])

    def test_slot_required(self):
        with db() as c:
            c.execute("DELETE FROM subscriptions")
        r = self.client.post("/api/servers", json={"guild_name": "G", "channel_name": "bump", "bot_name": "DISBOARD"})
        self.assertEqual(r.status_code, 402)

    def test_create_and_list(self):
        sid = self.server()
        rows = self.client.get("/api/servers").json()
        self.assertTrue(any(x["id"] == sid for x in rows))

    def test_state_running(self):
        sid = self.server()
        self.assertEqual(self.client.post(f"/api/servers/{sid}/state", json={"state": "running"}).status_code, 200)

    def test_channel_once_per_day(self):
        sid = self.server()
        self.assertEqual(self.client.post(f"/api/servers/{sid}/channel",
                         json={"channel_id": "123456789012345", "channel_name": "b"}).status_code, 200)
        self.assertEqual(self.client.post(f"/api/servers/{sid}/channel",
                         json={"channel_id": "123456789012345", "channel_name": "b"}).status_code, 429)

    def test_classify(self):
        self.assertEqual(executor.classify("Bump done!")[0], "confirmed")
        self.assertEqual(executor.classify("Wait 2 hours")[0], "cooldown")
        self.assertEqual(executor.classify("Wait 2 hours")[1], 7200)
        self.assertEqual(executor.classify("solve the captcha")[0], "captcha")
        self.assertEqual(executor.classify("hello")[0], "unknown")

    def test_rotation_prefers_unused(self):
        sid = self.server()
        with db() as c:
            uid = c.execute("SELECT user_id FROM servers WHERE id=?", (sid,)).fetchone()[0]
            c.execute("UPDATE accounts SET last_used=? WHERE user_id=? AND label='a1'", (now(), uid))
            row = c.execute("SELECT * FROM servers WHERE id=?", (sid,)).fetchone()
        picked = engine.eligible(dict(row), set())
        self.assertEqual(picked["label"], "a2")

    def test_pool_minimum_blocks(self):
        sid = self.server()
        with db() as c:
            uid = c.execute("SELECT user_id FROM servers WHERE id=?", (sid,)).fetchone()[0]
            c.execute("UPDATE accounts SET status='attention' WHERE user_id=?", (uid,))
            row = dict(c.execute("SELECT * FROM servers WHERE id=?", (sid,)).fetchone())
        self.assertEqual(engine.pool_size(row), 0)


if __name__ == "__main__":
    unittest.main()