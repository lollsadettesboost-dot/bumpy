<!-- coderabbit-ai-generated:v1 -->

# Repository structure

- `app/`: Python application package.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:74e639c61d201147a874cfabe9fbb25772fea7136c5979400798a1b7fe36c2d9 -->

- `app/templates/`: templates used by the application; `variants/live/` and `variants/uploaded/` preserve alternative fragments.
- `app/static/variants/uploaded/`: an alternative stylesheet fragment from the later upload.

<!-- /coderabbit-ai-generated:v1 -->
- `app/static/`: styles and images served at `/static/`.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:df0ede6ed505c55e198cac43ae4ff6a534f948a7a5fece37e8517f751a0a56de -->

- `test_app.py`: existing Python tests.
- `data/`: local database directory; its contents are ignored by Git.

<!-- /coderabbit-ai-generated:v1 -->
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:2dfdf786de70316acb7089fd300acd2ae16ad6352b99383a5c2e80a4c4291961 -->

- `docs/`: engineering decisions and historical QA notes; `docs/live/` contains the later uploads.
- `tests/test_app.py`: the earlier simulation test suite, retained alongside the newer root test suite.
- `config/gitignore.txt`: original ignore rules from the later upload, also incorporated into `.gitignore`.

<!-- /coderabbit-ai-generated:v1 -->
- `start.py`, `requirements.txt`, and `.env.example`: local startup and configuration files.

## Current repository status

The uploads in this repository contain incompatible snapshots. The earlier documentation and tests describe a local simulation; the newer Python code includes live Discord and billing integrations. The account and setup template variants are preserved without switching which version is included by the dashboard.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:b42523a62da1fd61fab8ad89d797886271566f0d6c273cde31bcfd950709fe44 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:1f15b347fb5565d298bf4756c5a501d912dc927ce15e2770eed7a0cb7f48c76c -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:79f94e43d8f04f2472d08c3926053e972c5275f89d2a2c83d1bde4023a6e32c6 -->

The current code imports `app.billing` and `app.vault`, but neither module is present in the repository history. The dashboard also references missing `app/static/app.js`, and `app/templates/landing.html` contains invalid Jinja syntax. The uploaded alternative `variants/uploaded/icons.html` is incomplete and also contains invalid Jinja syntax. A Windows launcher is absent. The application and existing integration tests cannot run as checked in; the older setup and QA documents describe a different, incomplete snapshot and should not be taken as verification of this branch.

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->
