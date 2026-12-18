# Bumpy

Hosted Discord auto-bumper. Accounts join through a bot-created invite, get channel access from the bot, and bump on a learned cooldown.

No Discord commands are needed from you, and no computer has to stay open. Accounts are Discord user tokens, encrypted at rest with `TOKEN_KEY`. The Bumpy bot creates the bump channel, grants access, mints the invite and re-invites accounts that get removed.

See [repository structure and known gaps](docs/STRUCTURE.md) before running the application.

## Requirements

- Python 3.12 (local) or Docker with Compose (deploy)
- A Discord application with a bot: `BOT_TOKEN`, `BOT_APP_ID`, `BOT_PUBLIC_KEY`
- Public HTTPS origin for OAuth and the interactions endpoint
- `TOKEN_KEY` — generate once, back it up, never lose it