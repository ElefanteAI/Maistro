#!/usr/bin/env python3
from __future__ import annotations

import json
import os
import re
import urllib.request
from pathlib import Path


SCHEMA = "maestro-model-ownership-v1"
MARKER_NAME = ".maestro-model-ownership.json"
MODEL_NAME_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._/-]*(?::[A-Za-z0-9][A-Za-z0-9._-]*)?$")
DIGEST_RE = re.compile(r"^[0-9a-f]{64}$")


def valid_model_name(name: str) -> bool:
    return bool(MODEL_NAME_RE.fullmatch(str(name or "").strip()))


def model_digest(model_name: str) -> str:
    try:
        with urllib.request.urlopen("http://127.0.0.1:11434/api/tags", timeout=5) as response:
            payload = json.load(response)
    except Exception:
        return ""
    for model in payload.get("models", []):
        names = {str(model.get("name", "")), str(model.get("model", ""))}
        if model_name in names:
            digest = str(model.get("digest", "")).removeprefix("sha256:").lower()
            return digest if DIGEST_RE.fullmatch(digest) else ""
    return ""


def read_model_records(root: Path) -> list[dict[str, object]]:
    path = Path(root) / MARKER_NAME
    try:
        payload = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError, TypeError):
        return []
    if payload.get("schema") != SCHEMA or not isinstance(payload.get("models"), list):
        return []
    records = []
    for item in payload["models"]:
        if not isinstance(item, dict) or not valid_model_name(item.get("name", "")):
            continue
        digest = str(item.get("digest", "")).lower()
        records.append({
            "name": str(item["name"]),
            "digest": digest if DIGEST_RE.fullmatch(digest) else "",
            "source": "ollama-pull",
            "downloaded_by_maestro": bool(item.get("downloaded_by_maestro", True)),
        })
    return records


def read_owned_models(root: Path) -> list[dict[str, object]]:
    return [item for item in read_model_records(root) if item["downloaded_by_maestro"]]


def model_is_owned(root: Path, model_name: str) -> bool:
    return any(item["name"] == model_name for item in read_owned_models(root))


def record_model_state(root: Path, model_name: str, digest: str = "", *, downloaded_by_maestro: bool) -> None:
    if not valid_model_name(model_name):
        raise ValueError(f"Invalid Ollama model name: {model_name!r}")
    root = Path(root)
    records = [item for item in read_model_records(root) if item["name"] != model_name]
    normalized_digest = str(digest or "").removeprefix("sha256:").lower()
    records.append({
        "name": model_name,
        "digest": normalized_digest if DIGEST_RE.fullmatch(normalized_digest) else "",
        "source": "ollama-pull",
        "downloaded_by_maestro": downloaded_by_maestro,
    })
    payload = {"schema": SCHEMA, "models": records}
    root.mkdir(parents=True, exist_ok=True)
    path = root / MARKER_NAME
    temporary = path.with_suffix(path.suffix + ".tmp")
    temporary.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
    os.replace(temporary, path)


def record_owned_model(root: Path, model_name: str, digest: str = "") -> None:
    record_model_state(root, model_name, digest, downloaded_by_maestro=True)


def record_preexisting_model(root: Path, model_name: str, digest: str = "") -> None:
    record_model_state(root, model_name, digest, downloaded_by_maestro=False)
