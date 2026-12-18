<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:d020e29f559b78c07664018e5c0bbfa17734c256177933fdbb330fcbebaac8af -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:5ab6c25d0fc37d7b0e9b3f6cb4f5430ca3d1ad435b15f36c1c7bb5abd5d97121 -->

# Bumpy

Bumpy sends real Discord reminders for bumps. Sign in with Discord, choose a server you manage, and schedule a reminder. The bot delivers a DM to your signed-in account. Use the listing bot’s bump command and record it in Bumpy to start the next interval. A reminder is not counted as a bump.

## Configure Discord

In your Discord application, add a bot and register your `PUBLIC_URL` plus `/auth/discord/callback` as an OAuth redirect. Keep the application’s client secret and bot token on the server.

Copy `.env.example` to `.env` and set `PUBLIC_URL`, `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET` and `BOT_TOKEN`. Invite the official bot to a server you share with the receiving account and allow Discord DMs from server members. Discord can refuse a DM because of privacy settings or permissions; Bumpy records the outcome in Activity.

For the optional Discord commands, set `BOT_APP_ID` and `BOT_PUBLIC_KEY`. Set the application’s interactions endpoint to your public HTTPS origin plus `/discord/interactions`, invite it with application commands enabled, and run `python -m app.bot` from the installed Python environment. `/status` and `/health` show the calling user’s information.

## Run

Run `python3.12 start.py` from the repository root, or `py -3.12 start.py` on Windows. Open [the dashboard](http://localhost:8080/login). For Docker Compose, set `DOMAIN` and an HTTPS `PUBLIC_URL`, grant UID 10001 write access to `data/`, and run `docker compose up -d --build`. Run one application worker per database.

The default SQLite file is `data/reminders.db`. An older application database should remain separate: Bumpy rejects an incompatible file without changing it. `/healthz` reports whether the worker is available and whether Discord credentials are configured. It does not contact Discord.

## Scope and tests

Restricted account automation and paid plans from the incomplete prototype are outside the current application. Bumpy records a bump only when you report one. It never uses a Discord user token to send commands or log into an account.

Run `python -m unittest -v` inside the installed Python environment. The tests use SQLite and mocked Discord HTTP responses. See [repository structure](docs/STRUCTURE.md).

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->