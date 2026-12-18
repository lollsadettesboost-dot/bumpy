import os
from cryptography.fernet import Fernet, InvalidToken


def _f() -> Fernet:
    raw = os.getenv("TOKEN_KEY", "")
    if not raw:
        raise RuntimeError("TOKEN_KEY is not set")
    return Fernet(raw.encode())


def seal(token: str) -> str:
    return _f().encrypt(token.encode()).decode()


def open_(blob: str) -> str:
    try:
        return _f().decrypt(blob.encode()).decode()
    except InvalidToken:
        raise RuntimeError("TOKEN_KEY does not match stored tokens") from None