
# Engineering decisions

- Shift is a local simulation. BUMP_DRY_RUN other than 1 prevents startup. No user session tokens, account rotation, command discovery, interaction submission, CAPTCHA solving, or membership provisioning. There is no live mode or claim of parity with any external service.
- Discord OAuth uses identify and guilds only. An HttpOnly state cookie binds the browser to a single-use SQLite record with a ten-minute lifetime. HTTPX uses a 20-second timeout. Credentials are discarded after the login exchange. OAuth failures require a new sign-in; no automatic exchange retries. Only guild IDs and names are cached. Log failure classes instead of sensitive response bodies.
- Local registration and login are public JSON endpoints. Health is public for orchestrators. API routes require a seven-day session. OAuth login and local accounts are distinct. No automatic imports of localStorage or legacy credentials.

- Schema is specific to simulation. Accounts are unique labels per operator. The first enabled profile labels a simulation by default. With Cycle accounts on, each completed event advances the local label index. Queue bump marks the next scheduled simulation without changing its due time. Bump now still overrides that timer and consumes any queued request. Health checks local readiness only. Server names, channels and listing bots are simulation metadata. No token, permission, cooldown, challenge, or remote failure state; no configuration variables for absent integrations. History uses current server names and a deleted-profile fallback.

- One process and one scheduler thread per volume. Each one-second tick processes at most three due jobs sequentially. A short SQLite transaction commits simulated events, timers and group spacing together; failed batches roll back and retry next tick. All database access is serialized with a process lock and BEGIN IMMEDIATE, trading poll throughput for consistency. WAL and five-second busy timeout are enabled. Keep the volume local. History display is capped at 200; storage grows until server deletion.
- The mobile dashboard uses the supplied visual reference. Trial slots and reminders are local preferences; there is no billing enforcement or outbound delivery. Team access is read-only and covers names, status and next times for all servers.

- GET /healthz checks the database and scheduler thread, with a 15-second deadline since startup or the last successful tick. It does not probe Discord. No payment, translation, email or global counter services.

