#!/usr/bin/env python3

from __future__ import annotations

import importlib.util
import json
import os
import sys
import tempfile
from contextlib import contextmanager
from pathlib import Path
from unittest.mock import patch


ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))


def load_module(name: str, path: Path):
    spec = importlib.util.spec_from_file_location(name, path)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"Cannot load {path}")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


@contextmanager
def without_provider_overrides():
    names = [name for name in os.environ if name == "MAESTRO_PROVIDER" or name.endswith("_API_KEY")]
    prior = {name: os.environ.pop(name) for name in names}
    try:
        yield
    finally:
        os.environ.update(prior)


install = load_module("maestro_install_contract", ROOT / "install.py")
start = load_module("maestro_start_contract", ROOT / "start.py")
provider_catalog = json.loads((ROOT / "data" / "providers" / "llm.json").read_text(encoding="utf-8"))
providers = {provider["id"]: provider for provider in provider_catalog["providers"]}
expected_local_model = providers["ollama"]["defaults"]["model"]
windows_runtime = json.loads((ROOT / "installer" / "windows" / "runtime-manifest.json").read_text(encoding="utf-8"))

assert start.DEFAULT_OLLAMA_MODEL == expected_local_model
assert windows_runtime["model"]["name"] == expected_local_model

owner_url = start.launch_url(
    3001,
    {
        "DEEPSEEK_API_KEY": "configured-cloud-provider",
        "MAESTRO_TUTOR_TOKEN": "owner token",
    },
)
assert owner_url.startswith("http://127.0.0.1:3001/?")
assert "tutor_token=owner%20token" in owner_url
assert "partner=1" not in owner_url
assert "q=s3q05" not in owner_url
safe_owner_url = start.redact_launch_url(owner_url)
expected_safe_owner_url = f"http://127.0.0.1:3001/?v={start.VERSION.replace('.', '')}"
assert safe_owner_url == expected_safe_owner_url
assert "owner" not in safe_owner_url
assert "tutor_token" not in safe_owner_url

# Exercise the real stop entrypoint without touching any running application.
# The self-test must use its reserved port; ordinary stop retains .env policy.
for self_test, expected_port in (("1", 43127), ("0", 3001)):
    with patch.dict(os.environ, {"MAESTRO_LAUNCH_SELF_TEST": self_test, "PORT": "43127"}), \
            patch.object(sys, "argv", ["start.py", "--stop"]), \
            patch.object(start, "prepend_windows_tool_paths"), \
            patch.object(start, "load_env", return_value={"PORT": "3001"}), \
            patch.object(start, "stop_maestro", return_value=0) as stop:
        assert start.main() == 0
        stop.assert_called_once_with(expected_port)

with tempfile.TemporaryDirectory(prefix="maestro-local-install-") as temp_dir:
    env_path = Path(temp_dir) / ".env"
    install.ENV_PATH = env_path
    read_env_file = install.load_env_values
    install.load_env_values = lambda path=env_path: read_env_file(path)
    with without_provider_overrides():
        clean_config, clean_source = install.resolve_install_config()
    assert clean_source == "default local mode"
    assert clean_config["DEFAULT_PROVIDER"] == "ollama"
    assert clean_config["OLLAMA_MODEL"] == expected_local_model

    env_path.write_text(
        "DEFAULT_PROVIDER=ollama\n"
        "OLLAMA_MODEL=llama3.1:8b\n"
        "OLLAMA_BASE_URL=http://127.0.0.1:11434\n",
        encoding="utf-8",
    )
    with without_provider_overrides():
        existing_config, existing_source = install.resolve_install_config()
    assert existing_source == "existing .env"
    assert existing_config["OLLAMA_MODEL"] == "llama3.1:8b"

print("LOCAL INSTALL CONFIG: GREEN (clean install uses Gemma; existing model override preserved; provider does not select UI mode; status URLs redact Tutor credentials)")
