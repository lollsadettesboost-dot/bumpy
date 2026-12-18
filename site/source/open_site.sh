#!/usr/bin/env bash
cd "$(dirname "$0")"
if command -v python3 >/dev/null 2>&1; then
    (sleep 1 && (xdg-open "http://localhost:8080/index.html" 2>/dev/null || open "http://localhost:8080/index.html" 2>/dev/null)) &
    python3 -m http.server 8080
elif command -v python >/dev/null 2>&1; then
    (sleep 1 && (xdg-open "http://localhost:8080/index.html" 2>/dev/null || open "http://localhost:8080/index.html" 2>/dev/null)) &
    python -m http.server 8080
else
    xdg-open index.html 2>/dev/null || open index.html 2>/dev/null
fi
