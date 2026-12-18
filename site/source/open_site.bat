@echo off
cd /d "%~dp0"
start "" http://localhost:8080/index.html
python -m http.server 8080 2>nul || py -m http.server 8080 2>nul || python3 -m http.server 8080 2>nul
if %errorlevel% neq 0 (
    start index.html
)
