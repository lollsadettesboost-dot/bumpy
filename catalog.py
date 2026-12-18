import json, os

DEFAULT = {
    "DISBOARD": {"app_id": "302050872383242240", "command": "bump", "min_accounts": 2, "max_accounts": 4, "cooldown": 7200, "verified": True},
    "Discadia": {"app_id": "1121092042432860250", "command": "bump", "min_accounts": 1, "max_accounts": 4, "cooldown": 900, "verified": False},
    "OneBump": {"app_id": "1172679754526318602", "command": "bump", "min_accounts": 1, "max_accounts": 4, "cooldown": 900, "verified": False},
}


def all() -> dict[str, dict]:
    table = dict(DEFAULT)
    if os.getenv("CATALOG_JSON"):
        try:
            table.update(json.loads(os.environ["CATALOG_JSON"]))
        except ValueError:
            pass
    return table


def get(name: str) -> dict:
    entry = all().get(name)
    if not entry:
        raise KeyError(name)
    return entry


def names() -> list[str]:
    return sorted(all())