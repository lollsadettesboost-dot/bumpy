import asyncio
import json
import os
import sqlite3
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import httpx
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

from fastapi.testclient import TestClient

from app import billing, bot, executor, tasks
from app.db import db as live_db, init as live_init, now
from app.main import app
from app.reminders.db import db as reminder_db


class IntegratedApplicationTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        root = Path(directory.name)
        environment = patch.dict(os.environ, {
            'DB_PATH': str(root / 'live.db'),
            'REMINDERS_DB_PATH': str(root / 'reminders.db'),
            'BOT_TOKEN': '', 'BOT_APP_ID': '', 'BOT_PUBLIC_KEY': '',
            'DISCORD_CLIENT_ID': '', 'DISCORD_CLIENT_SECRET': '',
            'PUBLIC_URL': 'http://testserver',
        })
        environment.start()
        self.addCleanup(environment.stop)
        self.client = TestClient(app)
        self.client.__enter__()
        self.addCleanup(self.client.__exit__, None, None, None)
        with live_db() as c:
            uid = c.execute("INSERT INTO users(username,created_at) VALUES('live-user',?) RETURNING id", (now(),)).fetchone()[0]
            c.execute("INSERT INTO sessions VALUES('live-session',?,?)", (uid, now()))
        with reminder_db() as c:
            uid = c.execute("INSERT INTO users(discord_id,username,guilds,created_at) VALUES(?,?,?,?) RETURNING id",
                ('999999999999999999', 'reminder-user', json.dumps([{'id':'888888888888888888','name':'Fixture'}]), now())).fetchone()[0]
            c.execute("INSERT INTO sessions VALUES('reminder-session',?,?)", (uid, now()))

    def test_both_sites_and_separate_sessions(self):
        home = self.client.get('/')
        self.assertEqual(home.status_code, 200)
        self.assertIn('/reminders/', home.text)
        self.assertIn('/static/landing.js', home.text)
        self.assertNotIn('<script>', home.text)
        purchase = self.client.get('/purchase')
        self.assertEqual(purchase.status_code, 200)
        self.assertIn('/static/purchase.js', purchase.text)
        self.assertNotIn('<script>', purchase.text)
        self.assertEqual(self.client.get('/reminders/').status_code, 200)
        self.client.cookies.set('sid', 'live-session')
        self.client.cookies.set('reminder_sid', 'reminder-session')
        reminder = self.client.get('/reminders/dashboard')
        self.assertEqual(reminder.status_code, 200)
        self.assertIn('Fixture', reminder.text)
        self.assertIn('/reminders/api/schedules', self.client.get('/static/reminders-app.js').text)
        self.assertEqual(self.client.get('/api/guilds').status_code, 200)
        dashboard = self.client.get('/dashboard')
        self.assertEqual(dashboard.status_code, 200, dashboard.text)
        self.assertIn('Promemoria', dashboard.text)
        created = self.client.post('/reminders/api/schedules', json={
            'guild_id':'888888888888888888','listing':'DISBOARD','interval_minutes':120,
        })
        self.assertEqual(created.status_code, 201, created.text)
        self.assertEqual(self.client.post('/reminders/api/logout', json={}).status_code, 200)
        self.assertEqual(self.client.get('/api/guilds').status_code, 200)
        self.assertEqual(self.client.post('/reminders/api/schedules', json={
            'guild_id':'888888888888888888','listing':'DISBOARD','interval_minutes':120,
        }).status_code, 401)

    def test_captured_home_uses_local_prices_and_real_preview_endpoint(self):
        home = self.client.get('/')
        self.assertIn('/static/site/landing_2.css', home.text)
        self.assertIn('/purchase?plan=3', home.text)
        self.assertIn('$7.99', home.text)
        self.assertIn('"24": 4799', home.text)
        self.assertIn('id="slot-count"', home.text)
        self.assertNotIn('capturedAPIs', home.text)
        self.assertNotIn('autobumper.cc', home.text)
        self.assertEqual(self.client.get('/static/site/landing_2.css').status_code, 200)
        self.assertEqual(self.client.post('/api/preview', json={'invite': 'example'}).status_code, 401)
        self.client.cookies.set('sid', 'live-session')
        with patch('app.main.discord.resolve_invite', return_value={
            'guild_id': '123', 'guild_name': 'Fixture', 'icon': None, 'members': 12,
        }) as resolve:
            result = self.client.post('/api/preview', json={'invite': 'https://discord.gg/example'})
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.json()['guild_name'], 'Fixture')
        resolve.assert_called_once_with('example')

    def test_reminder_oauth_uses_separate_redirect_and_cookie(self):
        def transport(request):
            if request.url.path.endswith('/oauth2/token'):
                return httpx.Response(200, json={'access_token': 'synthetic'})
            if request.url.path.endswith('/users/@me'):
                return httpx.Response(200, json={'id': '777777777777777777'})
            return httpx.Response(200, json=[{'id':'888888888888888888', 'name':'Fixture', 'permissions':'32'}])
        with patch.dict(os.environ, DISCORD_CLIENT_ID='fixture', DISCORD_CLIENT_SECRET='fixture'):
            start = self.client.get('/reminders/auth/discord', follow_redirects=False)
            self.assertEqual(start.status_code, 307)
            self.assertIn('%2Freminders%2Fauth%2Fdiscord%2Fcallback', start.headers['location'])
            state = self.client.cookies['reminder_oauth']
            mocked = httpx.Client(base_url='https://discord.com/api/v10/', transport=httpx.MockTransport(transport))
            with patch('app.reminders.discord.httpx.Client', return_value=mocked):
                response = self.client.get('/reminders/auth/discord/callback', params={'state': state, 'code':'fixture'}, follow_redirects=False)
            self.assertEqual(response.status_code, 303)
            self.assertEqual(response.headers['location'], '/reminders/dashboard')
            self.assertIn('reminder_sid', self.client.cookies)

    def test_reminders_slash_command_uses_signed_main_endpoint(self):
        self.client.cookies.set('reminder_sid', 'reminder-session')
        self.client.post('/reminders/api/schedules', json={
            'guild_id':'888888888888888888','listing':'DISBOARD','interval_minutes':120,
        }).raise_for_status()
        body = json.dumps({'type':2, 'data':{'name':'reminders'}, 'guild_id':'888888888888888888',
                           'member':{'user':{'id':'999999999999999999'}}}).encode()
        private = Ed25519PrivateKey.generate()
        stamp = str(now())
        headers = {'content-type':'application/json', 'x-signature-timestamp':stamp,
                   'x-signature-ed25519':private.sign(stamp.encode()+body).hex()}
        with patch.dict(os.environ, BOT_PUBLIC_KEY=private.public_key().public_bytes_raw().hex()):
            response = self.client.post('/discord/interactions', content=body, headers=headers)
        self.assertEqual(response.status_code, 200)
        self.assertIn('DISBOARD', response.json()['data']['content'])
        self.assertEqual(response.json()['data']['flags'], 64)

    def test_crypto_never_grants_access_without_verification(self):
        self.client.cookies.set('sid', 'live-session')
        response = self.client.post('/api/billing/crypto', json={'asset':'btc','slots':1})
        self.assertEqual(response.status_code, 503)
        self.assertEqual(self.client.post('/api/billing/confirm?ref=fake&txid=fake', json={}).status_code, 503)
        with self.assertRaisesRegex(RuntimeError, 'verification'):
            asyncio.run(billing.confirm_crypto('fake', 'fake'))
        with live_db() as c:
            self.assertEqual(c.execute('SELECT count(*) FROM payments').fetchone()[0], 0)
            self.assertEqual(c.execute('SELECT count(*) FROM subscriptions').fetchone()[0], 0)

    def test_signature_and_cooldown(self):
        self.assertFalse(bot.valid('', '', b'{}'))
        private = Ed25519PrivateKey.generate()
        body = b'{}'
        old_timestamp = '1'
        signature = private.sign(old_timestamp.encode() + body).hex()
        with patch.dict(os.environ, BOT_PUBLIC_KEY=private.public_key().public_bytes_raw().hex()):
            self.assertFalse(bot.valid(signature, old_timestamp, body))
        self.assertEqual(executor.classify('Wait 2 hours 5 minutes'), ('cooldown', 7500))
        self.assertEqual(executor.classify('Wait please'), ('cooldown', None))

    def test_cleanup_expires_cached_commands(self):
        with live_db() as c:
            c.execute("INSERT INTO command_cache(app_id, fetched_at) VALUES('old', ?)", (now() - 90000,))
        tasks.cleanup()
        with live_db() as c:
            self.assertEqual(c.execute("SELECT count(*) FROM command_cache").fetchone()[0], 0)

    def test_newer_database_is_not_modified(self):
        with tempfile.TemporaryDirectory() as directory:
            path = str(Path(directory) / 'legacy.db')
            with sqlite3.connect(path) as c:
                c.execute('PRAGMA user_version=3')
                c.execute('CREATE TABLE protected (note TEXT)')
                c.execute("INSERT INTO protected VALUES ('keep')")
            with patch.dict(os.environ, DB_PATH=path):
                with self.assertRaisesRegex(RuntimeError, 'separate DB_PATH'):
                    live_init()
            with sqlite3.connect(path) as c:
                self.assertEqual(c.execute('PRAGMA user_version').fetchone()[0], 3)
                self.assertEqual(c.execute('SELECT note FROM protected').fetchone()[0], 'keep')
                self.assertEqual(c.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall(), [('protected',)])
