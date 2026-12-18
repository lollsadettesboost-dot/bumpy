<!-- coderabbit-ai-generated:v1 -->

# Repository structure

- `app/`: Python application package.
- `app/templates/`: templates used by the application; `variants/live/` preserves the alternative account and setup fragments from the later upload.
- `app/static/`: styles and images served at `/static/`.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:df0ede6ed505c55e198cac43ae4ff6a534f948a7a5fece37e8517f751a0a56de -->

- `test_app.py`: existing Python tests.
- `data/`: local database directory; its contents are ignored by Git.

<!-- /coderabbit-ai-generated:v1 -->
- `docs/`: engineering decisions and historical QA notes.
- `start.py`, `requirements.txt`, and `.env.example`: local startup and configuration files.

## Current repository status

The uploads in this repository contain incompatible snapshots. The earlier documentation and tests describe a local simulation; the newer Python code includes live Discord and billing integrations. The account and setup template variants are preserved without switching which version is included by the dashboard.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:b42523a62da1fd61fab8ad89d797886271566f0d6c273cde31bcfd950709fe44 -->

The current code imports `app.billing` and `app.vault`, but neither module is present in the repository history. The dashboard also references missing `app/static/app.js` and `app/static/app.webmanifest`, and `app/templates/landing.html` contains invalid Jinja syntax. The documented Dockerfile, Compose configuration and Windows launcher are absent. The application and existing integration tests cannot run as checked in; the older setup and QA documents describe a different, incomplete snapshot and should not be taken as verification of this branch.

<!-- /coderabbit-ai-generated:v1 -->
