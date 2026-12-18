"""Avvia un workspace Bumpy locale con Python 3.12, usando solo la libreria standard."""

import hashlib
import os
from pathlib import Path
import shutil
import subprocess
import sys
import venv

ROOT = Path(__file__).resolve().parent


def main() -> None:
    if sys.version_info[:2] != (3, 12):
        raise SystemExit("Serve Python 3.12. Esegui: python3.12 start.py")
    os.chdir(ROOT)
    env = ROOT / ".venv"
    python = env / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
    if not python.exists():
        print("Creazione ambiente locale…", flush=True)
        venv.create(env, with_pip=True)
    marker = env / ".bumpy-requirements"
    checksum = hashlib.sha256(Path("requirements.txt").read_bytes()).hexdigest()
    if not marker.exists() or marker.read_text() != checksum:
        result = subprocess.run(
            [str(python), "-m", "pip", "install", "-r", "requirements.txt"]
        )
        if result.returncode:
            raise SystemExit(
                "Installazione dipendenze fallita. Controlla la connessione e riprova."
            )
        marker.write_text(checksum)
    if not Path(".env").exists():
        shutil.copyfile(".env.example", ".env")
        print(
            "Creato .env: imposta TOKEN_KEY prima di salvare account.\n"
            "  python3 -c \"from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())\"",
            flush=True,
        )
    try:
        port_number = int(os.getenv("BUMPY_PORT", "8080"))
    except ValueError:
        raise SystemExit("BUMPY_PORT deve essere un numero di porta valido.") from None
    if not 1 <= port_number <= 65535:
        raise SystemExit("BUMPY_PORT deve essere compreso tra 1 e 65535.")
    port = str(port_number)
    print(
        f"Apri http://localhost:{port}/login quando il server è avviato. Ctrl+C per uscire.",
        flush=True,
    )
    raise SystemExit(subprocess.call(
        [
            str(python),
            "-m",
            "uvicorn",
            "app.main:app",
            "--host",
            "127.0.0.1",
            "--port",
            port,
            "--no-access-log",
        ]
    ))


if __name__ == "__main__":
    main()