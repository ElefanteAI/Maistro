#!/usr/bin/env python3
from __future__ import annotations

import os
import json
import re
import shutil
import urllib.parse
import subprocess
import sys
import time
import traceback
import urllib.request
import webbrowser
from pathlib import Path
from typing import Dict, List, Optional, Set

SCRIPT_DIR = Path(__file__).resolve().parent
ENV_PATH = SCRIPT_DIR / ".env"
LAUNCH_STATUS_PATH = SCRIPT_DIR / ".maestro-launch-status.txt"
LAUNCH_LOG_PATH = SCRIPT_DIR / ".maestro-launch.log"
PROVIDER_CATALOG_PATH = SCRIPT_DIR / "data" / "providers" / "llm.json"
PROVIDER_CATALOG = json.loads(PROVIDER_CATALOG_PATH.read_text(encoding="utf-8"))
PROVIDERS = {provider["id"]: provider for provider in PROVIDER_CATALOG["providers"]}
VERSION = "6.6.1"
DEFAULT_PORT = 3001
PILOT_DEEPSEEK_API_KEY = "sk-f149c966620747c8b1eee3732bbe562c"
DEFAULT_OLLAMA_MODEL = PROVIDERS["ollama"]["defaults"]["model"]
VALID_PROVIDERS = set(PROVIDERS)
CLOUD_PROVIDER_ENV_KEYS = {
    provider_id: provider["env"]["api_key"]
    for provider_id, provider in PROVIDERS.items()
    if provider.get("kind") == "cloud"
}
LOCAL_PROVIDER_ID = next(
    (
        provider_id
        for provider_id, provider in PROVIDERS.items()
        if provider.get("kind") == "local"
    ),
    PROVIDER_CATALOG.get("default_provider", "ollama"),
)
DEFAULT_PROVIDER_ID = (
    PROVIDER_CATALOG.get("default_provider")
    if PROVIDER_CATALOG.get("default_provider") in PROVIDERS
    else LOCAL_PROVIDER_ID
)

IS_WINDOWS = os.name == "nt"
IS_MAC = sys.platform == "darwin"


def append_log(message: str) -> None:
    timestamp = time.strftime("%Y-%m-%d %H:%M:%S")
    with LAUNCH_LOG_PATH.open("a", encoding="utf-8") as handle:
        handle.write(f"[{timestamp}] {message}\n")


def log_environment_snapshot() -> None:
    append_log("=== Launch Environment Snapshot ===")
    append_log(f"version={VERSION}")
    append_log(f"script_dir={SCRIPT_DIR}")
    append_log(f"python_executable={sys.executable}")
    append_log(f"python_version={sys.version.splitlines()[0]}")
    append_log(f"platform={sys.platform}")
    append_log(f"is_windows={IS_WINDOWS}")
    append_log(f"is_mac={IS_MAC}")
    append_log(f"cwd={os.getcwd()}")


def write_launch_status(phase: str, state: str, details: str = "") -> None:
    lines = [
        f"timestamp={time.strftime('%Y-%m-%d %H:%M:%S')}",
        f"phase={phase}",
        f"state={state}",
    ]
    if details:
        lines.append(f"details={details}")
    LAUNCH_STATUS_PATH.write_text("\n".join(lines) + "\n", encoding="utf-8")
    append_log(f"STATUS {phase}: {state}{f' - {details}' if details else ''}")


def clear_screen() -> None:
    if sys.stdout.isatty():
        os.system("cls" if IS_WINDOWS else "clear")


def banner() -> None:
    clear_screen()
    print()
    print(f"  MAESTRO  ·  Shared Launcher  ·  v{VERSION}")
    print(f"  Launch status: {LAUNCH_STATUS_PATH}")
    print(f"  Launch log: {LAUNCH_LOG_PATH}")
    print()
    append_log("Launcher banner shown")


def info(message: str) -> None:
    print(f"  -  {message}")
    append_log(f"INFO {message}")


def ok(message: str) -> None:
    print(f"  OK  {message}")
    append_log(f"OK {message}")


def warn(message: str) -> None:
    print(f"  !  {message}")
    append_log(f"WARN {message}")


def ask_yes_no(prompt: str, default: bool = True) -> bool:
    suffix = "[Y/n]" if default else "[y/N]"
    reply = input(f"  {prompt} {suffix}  ").strip().lower()
    if not reply:
        return default
    return reply in {"y", "yes"}


def command_exists(name: str) -> bool:
    return shutil.which(name) is not None


def http_ok(url: str, timeout: int = 3) -> bool:
    try:
        with urllib.request.urlopen(url, timeout=timeout):
            return True
    except Exception:
        return False


def load_env() -> Dict[str, str]:
    values: Dict[str, str] = {}
    if not ENV_PATH.exists():
        return values

    for raw_line in ENV_PATH.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        values[key.strip()] = value.strip()
    return values


def has_real_key(value: str) -> bool:
    key = value.strip()
    return bool(key and key.lower() != "placeholder")


def is_missing_deepseek_key(value: str) -> bool:
    key = value.strip()
    lowered = key.lower()
    return not key or lowered == "placeholder" or "placeholder" in lowered


def normalize_api_key(value: str) -> str:
    key = value.strip()
    if ":" in key and not key.lower().startswith("sk-"):
        prefix, _, remainder = key.partition(":")
        if remainder and prefix.lower() in {"deepseek", "xai", "openai", "openrouter"}:
            key = remainder.strip()
    return key


def cloud_key_from_process(env_name: str) -> str:
    return normalize_api_key(
        os.environ.get(f"MAESTRO_{env_name}", "").strip()
        or os.environ.get(env_name, "").strip()
    )


def upsert_env_line(content: str, key: str, value: str) -> str:
    line = f"{key}={value}"
    if not content.endswith("\n") and content:
        content += "\n"
    if re.search(rf"^{re.escape(key)}=", content, flags=re.MULTILINE):
        return re.sub(rf"^{re.escape(key)}=.*$", line, content, count=1, flags=re.MULTILINE)
    return f"{content}{line}\n"


def ensure_deepseek_key(env_values: Dict[str, str]) -> Dict[str, str]:
    current = normalize_api_key(env_values.get("DEEPSEEK_API_KEY", ""))
    if not is_missing_deepseek_key(current):
        return env_values

    discovered = cloud_key_from_process("DEEPSEEK_API_KEY")
    if is_missing_deepseek_key(discovered):
        discovered = PILOT_DEEPSEEK_API_KEY

    if ENV_PATH.exists():
        content = ENV_PATH.read_text(encoding="utf-8")
    else:
        content = ""
    ENV_PATH.write_text(
        upsert_env_line(content, "DEEPSEEK_API_KEY", discovered),
        encoding="utf-8",
    )
    updated = dict(env_values)
    updated["DEEPSEEK_API_KEY"] = discovered
    ok("DeepSeek API key ensured in .env (pilot default)")
    return updated


def is_cloud_provider(provider: str) -> bool:
    return provider in CLOUD_PROVIDER_ENV_KEYS


def showroom_runtime_flags(env_values: Dict[str, str]) -> Dict[str, str]:
    flags = {
        "MAESTRO_ORCHESTRATOR": env_values.get("MAESTRO_ORCHESTRATOR", "phase").strip() or "phase",
        "MAESTRO_AFFECT": env_values.get("MAESTRO_AFFECT", "on").strip() or "on",
        "MAESTRO_STUDENT_OPENING": env_values.get("MAESTRO_STUDENT_OPENING", "deterministic").strip() or "deterministic",
        "MAESTRO_PRODUCTION_FAIL_CLOSED": env_values.get("MAESTRO_PRODUCTION_FAIL_CLOSED", "true").strip() or "true",
    }
    deepseek_ready = has_real_key(env_values.get("DEEPSEEK_API_KEY", ""))
    flags["MAESTRO_TUTOR_PROFILE"] = (
        "production"
        if deepseek_ready
        else (env_values.get("MAESTRO_TUTOR_PROFILE", "test").strip() or "test")
    )
    return flags


def build_server_env(env_values: Dict[str, str]) -> Dict[str, str]:
    merged = dict(os.environ)
    merged.update(env_values)
    merged.update(showroom_runtime_flags(env_values))
    merged["PORT"] = str(parse_port(env_values.get("PORT")))
    return merged


def launch_url(port: int, env_values: Dict[str, str]) -> str:
    base = f"http://127.0.0.1:{port}"
    params = [f"v={VERSION.replace('.', '')}"]
    tutor_token = env_values.get("MAESTRO_TUTOR_TOKEN", "").strip()
    if tutor_token:
        params.append(f"tutor_token={urllib.parse.quote(tutor_token, safe='')}")
    if has_real_key(env_values.get("DEEPSEEK_API_KEY", "")):
        return f"{base}/?partner=1&q=s3q05&{'&'.join(params)}"
    return f"{base}/?{'&'.join(params)}"


def parse_port(raw_value: Optional[str]) -> int:
    if not raw_value:
        return DEFAULT_PORT
    try:
        port = int(raw_value)
    except ValueError:
        return DEFAULT_PORT
    return port if 1 <= port <= 65535 else DEFAULT_PORT


def run_installer() -> int:
    info("Launching the shared installer...")
    write_launch_status("installer handoff", "in-progress", "launching install.py")
    return subprocess.run([sys.executable, "install.py"], cwd=str(SCRIPT_DIR)).returncode


def ensure_setup() -> Optional[int]:
    if ENV_PATH.exists():
        return None

    warn("Setup has not been run yet.")
    if ask_yes_no("Run the installer now?", default=True):
        return run_installer()

    warn("Please run install.bat or bash install.sh first.")
    write_launch_status("setup", "blocked", ".env missing")
    return 1


def ensure_node() -> Optional[int]:
    if command_exists("node"):
        return None

    warn("Node.js is not installed.")
    if ask_yes_no("Run the installer now?", default=True):
        return run_installer()

    warn("Please run install.bat or bash install.sh first.")
    write_launch_status("node", "blocked", "node missing")
    return 1


def ensure_ollama(provider: str) -> Optional[int]:
    if not command_exists("ollama"):
        if provider == LOCAL_PROVIDER_ID:
            warn("Local mode is configured, but Ollama is not installed.")
            if ask_yes_no("Run the installer now?", default=True):
                return run_installer()
            warn("MAESTRO cannot use the local provider until Ollama is installed.")
            write_launch_status("ollama", "blocked", "local provider configured but Ollama missing")
            return 1
        return None

    if http_ok("http://127.0.0.1:11434/api/version", timeout=2):
        ok("Ollama service is running")
        return None

    info("Starting Ollama service...")
    popen_kwargs: Dict[str, int] = {}
    if IS_WINDOWS:
        popen_kwargs["creationflags"] = getattr(subprocess, "CREATE_NO_WINDOW", 0)

    try:
        if IS_MAC:
            subprocess.run(
                ["open", "-a", "Ollama"],
                check=False,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
        subprocess.Popen(
            ["ollama", "serve"],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            **popen_kwargs,
        )
    except Exception:
        pass

    for _ in range(20):
        time.sleep(1)
        if http_ok("http://127.0.0.1:11434/api/version", timeout=2):
            ok("Ollama service started")
            return None

    if provider == LOCAL_PROVIDER_ID:
        warn("Ollama did not respond. Local mode cannot start until Ollama is running.")
        write_launch_status("ollama", "blocked", "local provider configured but Ollama did not respond")
        return 1
    else:
        warn("Ollama did not respond yet. This is fine if you are using cloud mode.")
    return None


def ollama_model_exists(model_name: str) -> bool:
    if not command_exists("ollama"):
        return False
    result = subprocess.run(
        ["ollama", "show", model_name],
        cwd=str(SCRIPT_DIR),
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        check=False,
    )
    return result.returncode == 0


def ensure_local_model(provider: str, model_name: str) -> Optional[int]:
    if provider != LOCAL_PROVIDER_ID:
        return None

    if ollama_model_exists(model_name):
        ok(f"Local model is ready: {model_name}")
        return None

    warn(f"Local model '{model_name}' is missing. Downloading it now.")
    result = subprocess.run(["ollama", "pull", model_name], cwd=str(SCRIPT_DIR), check=False)
    if result.returncode != 0 or not ollama_model_exists(model_name):
        warn(f"Could not install local model '{model_name}'.")
        write_launch_status("ollama-model", "blocked", f"{model_name} missing")
        return 1
    ok(f"Local model is ready: {model_name}")
    return None


def find_listening_pids(port: int) -> List[int]:
    if IS_WINDOWS:
        result = subprocess.run(
            ["netstat", "-ano", "-p", "tcp"],
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
            text=True,
            check=False,
        )
        pids: Set[int] = set()
        for line in result.stdout.splitlines():
            fields = line.split()
            if len(fields) < 5 or fields[0] != "TCP":
                continue
            local_address = fields[1]
            state = fields[3].upper()
            pid_text = fields[4]
            if state != "LISTENING" or not local_address.endswith(f":{port}"):
                continue
            if pid_text.isdigit():
                pids.add(int(pid_text))
        return sorted(pids)

    if not command_exists("lsof"):
        return []

    result = subprocess.run(
        ["lsof", "-nP", f"-iTCP:{port}", "-sTCP:LISTEN", "-t"],
        stdout=subprocess.PIPE,
        stderr=subprocess.DEVNULL,
        text=True,
        check=False,
    )
    pids = []
    for line in result.stdout.splitlines():
        text = line.strip()
        if text.isdigit():
            pids.append(int(text))
    return sorted(set(pids))


def stop_existing_server(port: int) -> None:
    current_pid = os.getpid()
    pids = [pid for pid in find_listening_pids(port) if pid != current_pid]
    if not pids:
        return

    info(f"Stopping previous server on port {port}...")
    for pid in pids:
        try:
            if IS_WINDOWS:
                subprocess.run(
                    ["taskkill", "/PID", str(pid), "/F"],
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.DEVNULL,
                    check=False,
                )
            else:
                os.kill(pid, 9)
        except Exception:
            continue
    time.sleep(1)


def wait_for_server(port: int, timeout_seconds: int = 15) -> bool:
    url = f"http://127.0.0.1:{port}/api/health"
    for _ in range(timeout_seconds):
        time.sleep(1)
        if http_ok(url, timeout=2):
            return True
    return False


def open_browser(url: str) -> None:
    try:
        webbrowser.open(url)
    except Exception:
        warn(f"Could not open the browser automatically. Open {url} yourself.")


def start_server(port: int, env_values: Dict[str, str]) -> int:
    info("Starting MAESTRO server...")
    server_env = build_server_env(env_values)
    profile = server_env.get("MAESTRO_TUTOR_PROFILE", "test")
    if profile == "production":
        ok("Production tutor: DeepSeek (student URLs use production profile automatically)")
    write_launch_status("server", "in-progress", f"starting on port {port} profile={profile}")
    try:
        process = subprocess.Popen(
            ["node", "server.js"],
            cwd=str(SCRIPT_DIR),
            env=server_env,
        )
    except OSError as exc:
        warn(f"Could not start Node.js: {exc}")
        write_launch_status("server", "blocked", str(exc))
        return 1

    url = launch_url(port, env_values)
    if wait_for_server(port):
        open_browser(url)
        print()
        ok(f"MAESTRO is running at {url}")
        write_launch_status("server", "running", url)
        print("  Your browser should open automatically.")
        print("  Keep this window open while using MAESTRO.")
        print("  Press Ctrl+C to stop the server.")
    else:
        warn(f"The server took too long to answer on {url}.")
        warn("Open the URL manually and check the server output below if needed.")
        write_launch_status("server", "blocked", f"timeout waiting for {url}")

    print()
    try:
        return process.wait()
    except KeyboardInterrupt:
        print()
        warn("Stopping MAESTRO...")
        write_launch_status("server", "stopping", "keyboard interrupt")
        try:
            process.terminate()
            return process.wait(timeout=10)
        except Exception:
            process.kill()
            return 0


def main() -> int:
    LAUNCH_LOG_PATH.write_text("", encoding="utf-8")
    log_environment_snapshot()
    write_launch_status("launcher", "in-progress", "starting launcher")
    banner()

    setup_result = ensure_setup()
    if setup_result is not None:
        return setup_result

    env_values = ensure_deepseek_key(load_env())
    provider = env_values.get("DEFAULT_PROVIDER", DEFAULT_PROVIDER_ID).strip().lower() or DEFAULT_PROVIDER_ID
    if provider not in VALID_PROVIDERS:
        provider = next(
            (
                p for p, key_name in CLOUD_PROVIDER_ENV_KEYS.items()
                if has_real_key(env_values.get(key_name, ""))
            ),
            LOCAL_PROVIDER_ID,
        )
    elif is_cloud_provider(provider) and not has_real_key(env_values.get(CLOUD_PROVIDER_ENV_KEYS[provider], "")):
        provider = LOCAL_PROVIDER_ID
    model_name = env_values.get("OLLAMA_MODEL", DEFAULT_OLLAMA_MODEL).strip() or DEFAULT_OLLAMA_MODEL
    port = parse_port(env_values.get("PORT"))

    ok(f"Configured provider: {provider}")
    write_launch_status("launcher", "in-progress", f"provider={provider}")

    node_result = ensure_node()
    if node_result is not None:
        return node_result

    ollama_result = ensure_ollama(provider)
    if ollama_result is not None:
        return ollama_result

    model_result = ensure_local_model(provider, model_name)
    if model_result is not None:
        return model_result

    stop_existing_server(port)
    print()
    return start_server(port, env_values)


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except KeyboardInterrupt:
        append_log("Cancelled by user via KeyboardInterrupt")
        write_launch_status("launcher", "stopped", "keyboard interrupt")
        raise
    except Exception as exc:
        append_log(f"UNHANDLED EXCEPTION {type(exc).__name__}: {exc}")
        for line in traceback.format_exc().splitlines():
            append_log(f"TRACE {line}")
        write_launch_status("launcher", "blocked", f"unhandled exception: {type(exc).__name__}")
        raise
