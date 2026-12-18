<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:f4d8f01bd88a392c7fc733ca2d637cca656a4bda98e73fd082b25920de6bd1a7 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:32c5716e80843c02b575f748498d8011f81b434d38fbcf361e8aae4bc9014571 -->

# Repository structure

- `app/main.py`, `app/discord.py`: dashboard, OAuth, session handling, and schedule ownership.
- `app/engine.py`, `app/notify.py`: reminder worker and delivery through the official Discord bot.
- `app/bot.py`: signed Discord interactions for status and health.
- `app/db.py`: SQLite schema for schedules, sessions, and delivery history.
- `app/templates/`, `app/static/`: active dashboard and browser assets.
- `tests/`: current integration tests using synthetic accounts and mocked Discord calls.
- `docs/live/`, `docs/historical/`: material from earlier versions, outside application and test discovery.

The active path is the Discord reminder application described in [README](../README.md). Earlier contracts are preserved as project history; revision `ed5af26` contains the incomplete live prototype.

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->
