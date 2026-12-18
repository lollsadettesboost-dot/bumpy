# Engineering decisions

- Live mode only. Accounts are Discord user tokens, encrypted with Fernet under TOKEN_KEY. Without TOKEN_KEY the app refuses to store tokens.
- Presence and confirmations require the gateway. An interaction POST returns 204; the listing bot's reply arrives as MESSAGE_CREATE. No socket, no confirmation.
- Provisioning is bot-driven: the bot creates the channel, sets overwrites by user ID, and mints its own invite. The customer's invite is only used to resolve the guild.
- Rotation is least-recently-used over healthy, present accounts. Only a confirmed bump reschedules the server. Cooldowns are stored per account and per server.
- Three consecutive failures park an account. Two healthy accounts are the DISBOARD floor; below it the server waits.
- Silence is a failure. CONFIRM_TIMEOUT is explicit and lands as `no reply`.
- Verification gates and membership screening are detected, not bypassed.
- One process, one asyncio loop, one SQLite volume. WAL plus BEGIN IMMEDIATE under a process lock.