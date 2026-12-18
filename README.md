
# Shift

Self-hosted schedule simulator for Discord communities. No Discord commands, membership changes, or messages are sent. Use a private network or restrict ingress to operators: registration is open. Local login allows eight attempts per client address and username in five minutes, including successful attempts. Set FORWARDED_ALLOW_IPS only to trusted proxy addresses, otherwise clients behind Caddy share the same address. The healthy /healthz response includes live: false. Channel ID is optional simulation metadata.

> **Repository status:** The current uploads are incomplete and combine incompatible versions. See [structure and known gaps](docs/STRUCTURE.md) before using the setup instructions below.

## Local

From this directory with Python 3.12:

```sh
python3.12 -m venv .venv
.venv/bin/pip install -r requirements.txt
cp .env.example .env
.venv/bin/uvicorn app.main:app --port 8080 --no-access-log
```

Open http://localhost:8080/login. Choose Create local account (3–32 letters, digits, underscore, period or hyphen; password at least 8 characters). Add a test label in Settings → Accounts. Under Servers, add a named server, channel and listing bot, then enable Auto bump. Check Activity for the simulated result. Bump now overrides the timer for running simulations. Deleting a server permanently deletes its history.

Optional Discord login: set PUBLIC_URL to the external origin without trailing slash. Register that origin plus /auth/discord/callback in the Discord application, and set DISCORD_CLIENT_ID and DISCORD_CLIENT_SECRET in .env. Restart and use Continue with Discord. This opens a separate workspace with a list of manageable guilds captured at login. Sign in again to refresh the list. For HTTPS deployments use an https:// origin for Secure cookies. Keep callback URLs and query strings out of proxy logs.

## Docker Compose and Caddy

Install Docker with Compose, copy .env.example to .env, set DOMAIN to your hostname and PUBLIC_URL to https:// followed by that hostname. Point DNS to the host and allow inbound TCP 80 and 443 from the appropriate networks. Caddy handles TLS. Prepare the writable bind mount and start:

```sh
sudo install -d -o 10001 -g 10001 -m 750 data
docker compose up -d --build
docker compose logs -f app
```

## Oracle Cloud or other VPS

Use a Linux VM with persistent local disk. Set ingress in both the cloud network and host firewall, restrict SSH to administrators, and follow the Compose steps above. Keep port 8080 internal. Monitor /healthz, free disk, and worker logs. Stop the app before copying the complete data directory for backup; restore with UID 10001 ownership.

## Railway

Deploy with the Dockerfile and one replica. Mount a persistent writable volume at /srv/data, set PUBLIC_URL to the generated HTTPS origin (DB_PATH already defaults to /srv/data/bumpy.db) and set /healthz as the health check. The image uses PORT or 8080. Ensure UID 10001 can write the volume. Use Railway TLS directly. Disable sleeping for continuous simulations. Set TRUST_PROXY=1 because Railway is the only ingress, and REGISTRATION_OPEN=0 after creating your account to close public sign-up.

## Verification

Run `.venv/bin/python -m unittest -v`. See [QA](docs/QA.md) for coverage and [decisions](docs/DECISIONS.md) for scope.