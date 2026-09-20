#!/usr/bin/env python3
from __future__ import annotations

import datetime
import hashlib
import json
import os
import platform
import shutil
import subprocess
import sys
import tempfile
import time
import traceback
import urllib.request
import zipfile
from pathlib import Path
from typing import Optional, Sequence, Tuple, Union

from maestro_model_ownership import (
    model_digest,
    model_is_owned,
    record_owned_model,
    record_preexisting_model,
)

SCRIPT_DIR = Path(__file__).resolve().parent
ENV_PATH = SCRIPT_DIR / ".env"
STATUS_PATH = SCRIPT_DIR / ".maestro-install-status.txt"
SUMMARY_PATH = SCRIPT_DIR / ".maestro-install-summary.txt"
LOG_PATH = SCRIPT_DIR / ".maestro-install.log"
WINDOWS_RUNTIME_MANIFEST_PATH = SCRIPT_DIR / "installer" / "windows" / "runtime-manifest.json"
PROVIDER_CATALOG_PATH = SCRIPT_DIR / "data" / "providers" / "llm.json"
PROVIDER_CATALOG = json.loads(PROVIDER_CATALOG_PATH.read_text(encoding="utf-8"))
PROVIDERS = {provider["id"]: provider for provider in PROVIDER_CATALOG["providers"]}
VERSION = "6.10.3"
PORT = 3001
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
MIN_PYTHON = (3, 8)

IS_WINDOWS = os.name == "nt"
IS_MAC = sys.platform == "darwin"
IS_LINUX = sys.platform.startswith("linux")
PACKAGED_INSTALL = os.environ.get("MAESTRO_PACKAGED_INSTALL") == "1"
DEFER_LAUNCH = os.environ.get("MAESTRO_DEFER_LAUNCH") == "1"


def _strip_markup(text: str) -> str:
    result: list[str] = []
    in_tag = False
    for char in text:
        if char == "[":
            in_tag = True
            continue
        if char == "]" and in_tag:
            in_tag = False
            continue
        if not in_tag:
            result.append(char)
    return "".join(result)


def load_env_values(path: Path = ENV_PATH) -> dict[str, str]:
    values: dict[str, str] = {}
    if not path.exists():
        return values

    for raw_line in path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        values[key.strip()] = value.strip()
    return values


def has_real_key(value: str) -> bool:
    key = value.strip()
    return bool(key and key.lower() != "placeholder")


def normalize_port_value(raw_value: str) -> str:
    try:
        port = int(raw_value)
    except (TypeError, ValueError):
        return str(PORT)
    return str(port) if 1 <= port <= 65535 else str(PORT)


def _ensure_pip() -> None:
    try:
        subprocess.run(
            [sys.executable, "-m", "pip", "--version"],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
    except Exception:
        subprocess.run(
            [sys.executable, "-m", "ensurepip", "--upgrade"],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )


def _install_rich() -> bool:
    # Homebrew Python on macOS can reject global pip mutations.
    # Try a user-scoped install first and fall back without blocking install.
    try:
        subprocess.run(
            [sys.executable, "-m", "pip", "install", "--user", "rich", "--quiet"],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        return True
    except Exception:
        return False


class _PlainStatus:
    def __enter__(self) -> "_PlainStatus":
        return self

    def __exit__(self, exc_type, exc, tb) -> bool:
        return False


class _PlainPanel:
    def __init__(self, renderable, **_: object) -> None:
        self.renderable = renderable


class _PlainText:
    @staticmethod
    def from_markup(text: str) -> str:
        return _strip_markup(text)


class _PlainConsole:
    def __init__(self) -> None:
        self.file = sys.stdout

    def clear(self) -> None:
        if getattr(self.file, "isatty", lambda: False)():
            os.system("cls" if IS_WINDOWS else "clear")

    def print(self, *objects, **_: object) -> None:
        parts = []
        for obj in objects:
            if isinstance(obj, _PlainPanel):
                obj = obj.renderable
            text = _strip_markup(str(obj))
            if text:
                parts.append(text)
        print(" ".join(parts), file=self.file)

    def status(self, *_: object, **__: object) -> _PlainStatus:
        return _PlainStatus()

    def input(self, prompt: str = "") -> str:
        return input(_strip_markup(prompt))


def _load_console_types():
    if PACKAGED_INSTALL:
        return _PlainConsole, _PlainPanel, _PlainText
    try:
        from rich.console import Console as RichConsole
        from rich.panel import Panel as RichPanel
        from rich.text import Text as RichText

        return RichConsole, RichPanel, RichText
    except Exception:
        _ensure_pip()
        if _install_rich():
            try:
                from rich.console import Console as RichConsole
                from rich.panel import Panel as RichPanel
                from rich.text import Text as RichText

                return RichConsole, RichPanel, RichText
            except Exception:
                pass
        return _PlainConsole, _PlainPanel, _PlainText


Console, Panel, Text = _load_console_types()


console = Console()
INTERACTIVE_OUTPUT = bool(getattr(console.file, "isatty", lambda: False)())


def _ensure_rich() -> None:
    if Console is _PlainConsole:
        return

    _ensure_pip()
    _install_rich()


_ensure_rich()


def _supports_text(text: str) -> bool:
    encoding = getattr(console.file, "encoding", None) or getattr(sys.stdout, "encoding", None) or "utf-8"
    try:
        text.encode(encoding)
        return True
    except Exception:
        return False


STEP_MARK = "▶" if _supports_text("▶") else ">"
OK_MARK = "✓" if _supports_text("✓") else "OK"
WARN_MARK = "!"
FAIL_MARK = "✗" if _supports_text("✗") else "ERROR"
PHASE_ORDER = [
    "Provider selection",
    "Node.js",
    "Project dependencies",
    "Ollama",
    "AI model",
    "Configuration",
    "Launch",
]
PHASE_STATE = {phase: ("pending", "") for phase in PHASE_ORDER}


def append_log(message: str) -> None:
    timestamp = datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    with LOG_PATH.open("a", encoding="utf-8") as handle:
        handle.write(f"[{timestamp}] {message}\n")


def log_environment_snapshot() -> None:
    append_log("=== Environment Snapshot ===")
    append_log(f"version={VERSION}")
    append_log(f"script_dir={SCRIPT_DIR}")
    append_log(f"python_executable={sys.executable}")
    append_log(f"python_version={sys.version.splitlines()[0]}")
    append_log(f"platform={platform.platform()}")
    append_log(f"is_windows={IS_WINDOWS}")
    append_log(f"is_mac={IS_MAC}")
    append_log(f"is_linux={IS_LINUX}")
    append_log(f"interactive_output={INTERACTIVE_OUTPUT}")
    append_log(f"stdin_isatty={bool(getattr(sys.stdin, 'isatty', lambda: False)())}")
    append_log(f"cwd={os.getcwd()}")
    append_log(f"admin={is_windows_admin() if IS_WINDOWS else True}")
    append_log(f"env_MAESTRO_PROVIDER={os.environ.get('MAESTRO_PROVIDER', '')}")
    for provider, key_env in CLOUD_PROVIDER_ENV_KEYS.items():
        append_log(f"env_MAESTRO_{key_env}_present={bool(os.environ.get(f'MAESTRO_{key_env}'))}")


def write_summary() -> None:
    lines = [
        "MAESTRO Installation Summary",
        f"Generated: {datetime.datetime.now().strftime('%Y-%m-%d %H:%M:%S')}",
        "",
    ]
    for phase in PHASE_ORDER:
        state, details = PHASE_STATE.get(phase, ("pending", ""))
        line = f"{phase}: {state}"
        if details:
            line += f" ({details})"
        lines.append(line)
    SUMMARY_PATH.write_text("\n".join(lines) + "\n", encoding="utf-8")


def set_phase_state(phase: str, state: str, details: str = "") -> None:
    if phase in PHASE_STATE:
        PHASE_STATE[phase] = (state, details)
        write_summary()


def write_status(phase: str, state: str, details: str = "") -> None:
    timestamp = datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    lines = [
        f"timestamp={timestamp}",
        f"phase={phase}",
        f"state={state}",
    ]
    if details:
        lines.append(f"details={details}")
    STATUS_PATH.write_text("\n".join(lines) + "\n", encoding="utf-8")
    append_log(f"STATUS {phase}: {state}{f' - {details}' if details else ''}")


def banner() -> None:
    console.clear()
    console.print()
    title = "M A E S T R O   ·   One-Click Installer"
    subtitle = f"Shared install engine  ·  Windows / macOS / Linux  ·  v{VERSION}"
    if not INTERACTIVE_OUTPUT:
        console.print(f"  MAESTRO - One-Click Installer")
        console.print(f"  Shared install engine - Windows / macOS / Linux - v{VERSION}")
        console.print()
        console.print(f"  Status file: {STATUS_PATH}")
        console.print(f"  Summary file: {SUMMARY_PATH}")
        console.print(f"  Log file: {LOG_PATH}")
        console.print()
        append_log(f"Installer banner shown. Status file: {STATUS_PATH}")
        return
    console.print(
        Panel(
            Text.from_markup(f"[bold]{title}[/bold]\n{subtitle}"),
            border_style="cyan",
            padding=(1, 4),
        )
    )
    console.print()
    console.print(f"  Status file: {STATUS_PATH}")
    console.print(f"  Summary file: {SUMMARY_PATH}")
    console.print(f"  Log file: {LOG_PATH}")
    console.print()
    append_log("Installer banner shown")


def step(number: int, total: int, label: str) -> None:
    write_status(label, "in-progress", f"step {number} of {total}")
    set_phase_state(label, "in-progress", f"step {number} of {total}")
    console.print()
    console.print(f"  [bold cyan]{STEP_MARK}  Step {number}/{total}[/bold cyan]  —  {label}")
    append_log(f"STEP {number}/{total}: {label}")


def info(message: str) -> None:
    console.print(f"     •  {message}")
    append_log(f"INFO {message}")


def ok(message: str) -> None:
    console.print(f"     [green]{OK_MARK}[/green]  {message}")
    append_log(f"OK {message}")


def warn(message: str) -> None:
    console.print(f"     [yellow]{WARN_MARK}[/yellow]  {message}")
    append_log(f"WARN {message}")


def fail(message: str, details: Optional[str] = None) -> None:
    write_status("install", "blocked", message)
    console.print(f"     [red]{FAIL_MARK}:[/red]  {message}")
    append_log(f"FAIL {message}")
    if details:
        for line in details.strip().splitlines()[-8:]:
            console.print(f"        {line}")
            append_log(f"DETAIL {line}")
    raise SystemExit(1)


def npm_command() -> list[str]:
    return ["npm.cmd"] if IS_WINDOWS else ["npm"]


def is_cloud_provider(provider: str) -> bool:
    return provider in CLOUD_PROVIDER_ENV_KEYS


def cloud_key_from_process(env_name: str) -> str:
    return (
        os.environ.get(f"MAESTRO_{env_name}", "").strip()
        or os.environ.get(env_name, "").strip()
    )


def provider_from_environment() -> tuple[dict[str, str], str]:
    api_keys = {
        provider: cloud_key_from_process(key_env)
        for provider, key_env in CLOUD_PROVIDER_ENV_KEYS.items()
    }
    provider_hint = os.environ.get("MAESTRO_PROVIDER", "").strip().lower()

    for provider, api_key in api_keys.items():
        if api_key:
            return {provider: api_key}, provider

    if provider_hint in VALID_PROVIDERS:
        return {}, provider_hint

    return {}, ""


def resolve_install_config() -> tuple[dict[str, str], str]:
    existing = load_env_values()
    api_keys = {
        provider: existing.get(key_env, "").strip()
        for provider, key_env in CLOUD_PROVIDER_ENV_KEYS.items()
    }
    provider = existing.get("DEFAULT_PROVIDER", "").strip().lower()
    if provider not in VALID_PROVIDERS:
        provider = next((p for p, key in api_keys.items() if has_real_key(key)), LOCAL_PROVIDER_ID)

    env_api_keys, env_provider = provider_from_environment()
    source = "default local mode"

    if env_api_keys:
        api_keys.update(env_api_keys)
        provider = env_provider
        source = "environment override"
    elif env_provider:
        if is_cloud_provider(env_provider) and not has_real_key(api_keys[env_provider]):
            provider = LOCAL_PROVIDER_ID
            source = "default local mode"
        else:
            provider = env_provider
            source = "environment override"
    elif existing:
        if is_cloud_provider(provider) and not has_real_key(api_keys[provider]):
            provider = LOCAL_PROVIDER_ID
        source = "existing .env"

    config: dict[str, str] = {}
    for provider_id, provider_def in PROVIDERS.items():
        env = provider_def.get("env", {})
        defaults = provider_def.get("defaults", {})
        api_key_env = env.get("api_key")
        if api_key_env:
            key = api_keys.get(provider_id, "")
            if has_real_key(key):
                config[api_key_env] = key
            else:
                config[api_key_env] = "placeholder"
        model_env = env.get("model")
        if model_env:
            config[model_env] = existing.get(model_env, "").strip() or defaults.get("model", "")
        base_url_env = env.get("base_url")
        if base_url_env:
            config[base_url_env] = existing.get(base_url_env, "").strip() or defaults.get("base_url", "")
        request = provider_def.get("request", {})
        for request_key, env_name in request.items():
            if not request_key.endswith("_env") or not isinstance(env_name, str):
                continue
            default_key = request_key.removesuffix("_env") + "_default"
            config[env_name] = existing.get(env_name, "").strip() or str(request.get(default_key, ""))
        for header in provider_def.get("headers", []):
            env_names = header.get("env", [])
            if isinstance(env_names, str):
                env_names = [env_names]
            if not env_names:
                continue
            env_name = env_names[0]
            config[env_name] = existing.get(env_name, "").strip() or str(header.get("default", ""))
    config["DEFAULT_PROVIDER"] = provider
    config["PORT"] = normalize_port_value(existing.get("PORT", "").strip())
    return config, source


def command_exists(name: str) -> bool:
    return shutil.which(name) is not None


def wait_for_command(name: str, timeout: int = 60) -> bool:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        refresh_windows_path()
        if command_exists(name):
            return True
        time.sleep(1)
    return False


def is_windows_admin() -> bool:
    if not IS_WINDOWS:
        return True
    try:
        import ctypes

        return bool(ctypes.windll.shell32.IsUserAnAdmin())
    except Exception:
        return False


def refresh_windows_path() -> None:
    if not IS_WINDOWS:
        return
    try:
        import winreg

        open_key = getattr(winreg, "OpenKey")
        query_value_ex = getattr(winreg, "QueryValueEx")
        close_key = getattr(winreg, "CloseKey")
        machine_root = getattr(winreg, "HKEY_LOCAL_MACHINE")
        machine = open_key(
            machine_root,
            r"SYSTEM\CurrentControlSet\Control\Session Manager\Environment",
        )
        machine_path, _ = query_value_ex(machine, "Path")
        close_key(machine)
    except Exception:
        machine_path = ""

    try:
        import winreg

        open_key = getattr(winreg, "OpenKey")
        query_value_ex = getattr(winreg, "QueryValueEx")
        close_key = getattr(winreg, "CloseKey")
        user_root = getattr(winreg, "HKEY_CURRENT_USER")
        user = open_key(user_root, r"Environment")
        user_path, _ = query_value_ex(user, "Path")
        close_key(user)
    except Exception:
        user_path = ""

    existing_path = os.environ.get("PATH", "")
    os.environ["PATH"] = ";".join(
        path for path in (existing_path, machine_path, user_path) if path
    )


def load_windows_runtime_manifest() -> dict:
    if not WINDOWS_RUNTIME_MANIFEST_PATH.exists():
        fail(f"Windows runtime manifest is missing: {WINDOWS_RUNTIME_MANIFEST_PATH}")
    return json.loads(WINDOWS_RUNTIME_MANIFEST_PATH.read_text(encoding="utf-8"))


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def download_verified_asset(asset: dict, destination: Path, phase: str) -> None:
    expected = str(asset.get("sha256", "")).lower()
    destination.parent.mkdir(parents=True, exist_ok=True)
    request = urllib.request.Request(
        str(asset["url"]),
        headers={"User-Agent": f"MAESTRO/{VERSION} Windows installer"},
    )
    try:
        with urllib.request.urlopen(request, timeout=90) as response, destination.open("wb") as output:
            total = int(response.headers.get("Content-Length", "0") or "0")
            received = 0
            while True:
                chunk = response.read(1024 * 1024)
                if not chunk:
                    break
                output.write(chunk)
                received += len(chunk)
                if total:
                    percent = min(100, int(received * 100 / total))
                    write_status(phase, "in-progress", f"Downloading runtime {percent}%")
    except Exception:
        destination.unlink(missing_ok=True)
        raise
    actual = sha256_file(destination)
    if actual != expected:
        destination.unlink(missing_ok=True)
        fail(
            f"Downloaded {destination.name} failed its integrity check.",
            f"Expected SHA-256 {expected}; received {actual}.",
        )


def remove_temporary_download(path: Path, attempts: int = 8, delay: float = 0.5) -> bool:
    for attempt in range(attempts):
        try:
            path.unlink(missing_ok=True)
            return True
        except PermissionError:
            if attempt + 1 < attempts:
                time.sleep(delay)
        except OSError as exc:
            warn(f"Temporary installer cleanup was deferred: {exc}")
            return False
    warn(f"Windows is still using temporary installer {path.name}; cleanup was deferred.")
    return False


def windows_architecture() -> str:
    return "arm64" if platform.machine().lower() in {"arm64", "aarch64"} else "x64"


def run_capture(
    cmd: Union[Sequence[str], str],
    description: str,
    shell: bool = False,
    timeout: Optional[int] = None,
) -> Tuple[bool, str]:
    with console.status(f"[cyan]{description}[/cyan]", spinner="dots"):
        result = subprocess.run(
            cmd,
            cwd=str(SCRIPT_DIR),
            shell=shell,
            text=True,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            timeout=timeout,
        )
    return result.returncode == 0, (result.stdout or "")


def run_live(
    cmd: Union[Sequence[str], str],
    description: str,
    shell: bool = False,
) -> bool:
    info(description)
    result = subprocess.run(cmd, cwd=str(SCRIPT_DIR), shell=shell)
    return result.returncode == 0


def read_stdout(cmd: Sequence[str], timeout: int = 10) -> str:
    try:
        result = subprocess.run(
            cmd,
            cwd=str(SCRIPT_DIR),
            text=True,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            timeout=timeout,
        )
        if result.returncode == 0:
            return (result.stdout or "").strip()
    except Exception:
        return ""
    return ""


def http_ok(url: str, timeout: int = 3) -> bool:
    try:
        with urllib.request.urlopen(url, timeout=timeout):
            return True
    except Exception:
        return False


def ollama_model_digest(model_name: str) -> str:
    return model_digest(model_name)


def ensure_node() -> None:
    step(1, 5, "Node.js")

    version = read_stdout(["node", "--version"])
    if version:
        try:
            major = int(version.lstrip("v").split(".")[0])
        except Exception:
            major = 0
        if major >= 18:
            ok(f"Node.js {version} is already installed")
            write_status("Node.js", "done", version)
            set_phase_state("Node.js", "done", version)
            return
        warn(f"Node.js {version} is too old. Upgrading to v18+.")

    if IS_WINDOWS:
        if command_exists("winget"):
            success, output = run_capture(
                [
                    "winget",
                    "install",
                    "--id",
                    "OpenJS.NodeJS.LTS",
                    "--accept-source-agreements",
                    "--accept-package-agreements",
                    "--silent",
                    "-e",
                ],
                "Installing Node.js via winget",
                timeout=1800,
            )
            refresh_windows_path()
            version = read_stdout(["node", "--version"])
            if version:
                try:
                    major = int(version.lstrip("v").split(".")[0])
                except Exception:
                    major = 0
                if major >= 18:
                    ok(f"Node.js {version} installed")
                    write_status("Node.js", "done", version)
                    set_phase_state("Node.js", "done", version)
                    return
            if not success:
                warn("winget Node.js install did not complete cleanly. Falling back to MSI.")
                if output:
                    info(output.splitlines()[-1])

        msi_path = Path(tempfile.gettempdir()) / "maestro-node.msi"
        arch = platform.machine().lower()
        if arch in ("arm64", "aarch64"):
            msi_url = "https://nodejs.org/dist/v20.11.1/node-v20.11.1-arm64.msi"
        else:
            msi_url = "https://nodejs.org/dist/v20.11.1/node-v20.11.1-x64.msi"
        info("Downloading Node.js installer\u2026")
        urllib.request.urlretrieve(msi_url, msi_path)
        success = run_live(
            ["msiexec", "/i", str(msi_path), "/qb", "REBOOT=ReallySuppress"],
            "Installing Node.js (UAC prompt may appear)",
        )
        try:
            msi_path.unlink()
        except OSError:
            pass
        refresh_windows_path()
        version = read_stdout(["node", "--version"])
        if success and version:
            ok(f"Node.js {version} installed")
            write_status("Node.js", "done", version)
            set_phase_state("Node.js", "done", version)
            return
        fail("Node.js installation failed.", "Install Node.js manually from https://nodejs.org and rerun install.bat")

    if IS_MAC:
        if not command_exists("brew"):
            if not run_live(
                [
                    "/bin/bash",
                    "-c",
                    "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)",
                ],
                "Installing Homebrew (required for Node.js)",
            ):
                fail("Homebrew installation failed.")
        if not run_live(["brew", "install", "node"], "Installing Node.js via Homebrew"):
            fail("Node.js installation via Homebrew failed.")
        version = read_stdout(["node", "--version"])
        if version:
            ok(f"Node.js {version} installed")
            write_status("Node.js", "done", version)
            set_phase_state("Node.js", "done", version)
            return
        fail("Node.js installation failed.")

    if IS_LINUX:
        if command_exists("apt-get"):
            cmd = "curl -fsSL https://deb.nodesource.com/setup_lts.x | sudo -E bash - && sudo apt-get install -y nodejs"
            if not run_live(cmd, "Installing Node.js via NodeSource + apt", shell=True):
                fail("Node.js installation via apt failed.")
        elif command_exists("dnf"):
            if not run_live(["sudo", "dnf", "install", "-y", "nodejs"], "Installing Node.js via dnf"):
                fail("Node.js installation via dnf failed.")
        elif command_exists("yum"):
            if not run_live(["sudo", "yum", "install", "-y", "nodejs"], "Installing Node.js via yum"):
                fail("Node.js installation via yum failed.")
        else:
            fail("No supported package manager found for Node.js installation.")
        version = read_stdout(["node", "--version"])
        if version:
            ok(f"Node.js {version} installed")
            write_status("Node.js", "done", version)
            set_phase_state("Node.js", "done", version)
            return
        fail("Node.js installation failed.")

    fail("Unsupported platform for Node.js installation.")


def ensure_dependencies() -> None:
    step(2, 5, "Project dependencies")
    if PACKAGED_INSTALL and (SCRIPT_DIR / "node_modules" / "express").is_dir():
        details = "production dependencies included in installer"
        ok("Packaged npm dependencies verified")
        write_status("Project dependencies", "done", details)
        set_phase_state("Project dependencies", "done", details)
        return
    success, output = run_capture([*npm_command(), "install", "--silent"], "Running npm install", timeout=1800)
    if success:
        ok("npm dependencies installed")
        write_status("Project dependencies", "done", "npm install completed")
        set_phase_state("Project dependencies", "done", "npm install completed")
        return
    fail("npm install failed.", output)


def ensure_ollama_running() -> bool:
    if http_ok("http://127.0.0.1:11434/api/version", timeout=2):
        ok("Ollama service is running")
        return True

    info("Starting Ollama service…")
    try:
        if IS_WINDOWS:
            subprocess.Popen(
                ["ollama", "serve"],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
            )
        elif IS_MAC:
            subprocess.run(["open", "-a", "Ollama"], check=False, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            subprocess.Popen(["ollama", "serve"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        else:
            subprocess.Popen(["ollama", "serve"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    except Exception:
        pass

    for _ in range(20):
        time.sleep(1)
        if http_ok("http://127.0.0.1:11434/api/version", timeout=2):
            ok("Ollama service started")
            return True
    return False


def ensure_ollama(provider: str) -> None:
    step(3, 5, "Ollama")
    if is_cloud_provider(provider):
        info("Cloud mode selected, but local Ollama is still required as the installed baseline.")

    if command_exists("ollama"):
        ok("Ollama is already installed")
        if ensure_ollama_running():
            write_status("Ollama", "done", "already installed and running")
            set_phase_state("Ollama", "done", "already installed and running")
            return
        fail("Ollama is installed but did not answer. Start Ollama manually and rerun the installer.")

    if IS_WINDOWS:
        if PACKAGED_INSTALL:
            runtime = load_windows_runtime_manifest()
            arch = windows_architecture()
            asset = runtime["ollama"]["assets"][arch]
            if asset.get("install_scope") not in {"current-user", "embedded"}:
                fail("The selected Ollama runtime is not approved for a standard-user installation.")
            temp_root = Path(tempfile.mkdtemp(prefix=f"maestro-ollama-{arch}-"))
            suffix = ".exe" if asset["kind"] == "installer" else ".zip"
            download_path = temp_root / f"ollama-{runtime['ollama']['version']}-{arch}{suffix}"
            info(f"Downloading Ollama {runtime['ollama']['version']} for Windows {arch}...")
            download_verified_asset(asset, download_path, "Ollama")

            if asset["kind"] == "installer":
                success = run_live(
                    [str(download_path), "/VERYSILENT", "/NORESTART", "/SUPPRESSMSGBOXES"],
                    "Installing Ollama for the current user",
                )
                remove_temporary_download(download_path)
                if not success or not wait_for_command("ollama"):
                    fail("Ollama installation failed.", "Rerun MAESTRO Setup to repair the installation.")
            else:
                runtime_root = SCRIPT_DIR / "runtime" / "ollama"
                if runtime_root.exists():
                    shutil.rmtree(runtime_root)
                runtime_root.mkdir(parents=True)
                with zipfile.ZipFile(download_path) as archive:
                    archive.extractall(runtime_root)
                remove_temporary_download(download_path)
                candidates = list(runtime_root.rglob("ollama.exe"))
                if not candidates:
                    fail("The Ollama ARM64 archive has an unexpected layout.")
                executable_dir = candidates[0].parent
                os.environ["PATH"] = f"{executable_dir};{os.environ.get('PATH', '')}"

            if not ensure_ollama_running():
                fail("Ollama was installed but its local service did not start.")
            details = f"Ollama {runtime['ollama']['version']} installed for {arch}"
            ok(details)
            write_status("Ollama", "done", details)
            set_phase_state("Ollama", "done", details)
            return

        if command_exists("winget"):
            success, output = run_capture(
                [
                    "winget",
                    "install",
                    "--id",
                    "Ollama.Ollama",
                    "--scope",
                    "user",
                    "--accept-source-agreements",
                    "--accept-package-agreements",
                    "--disable-interactivity",
                    "--silent",
                    "-e",
                ],
                "Installing Ollama via winget",
                timeout=1800,
            )
            refresh_windows_path()
            if command_exists("ollama"):
                ok("Ollama installed")
                ensure_ollama_running()
                write_status("Ollama", "done", "installed via winget")
                set_phase_state("Ollama", "done", "installed via winget")
                return
            if not success:
                warn("winget Ollama install did not complete cleanly. Falling back to direct installer.")
                if output:
                    info(output.splitlines()[-1])

        installer_path = Path(tempfile.gettempdir()) / "OllamaSetup.exe"
        info("Downloading Ollama installer…")
        urllib.request.urlretrieve("https://ollama.com/download/OllamaSetup.exe", installer_path)
        success = run_live([str(installer_path), "/S"], "Installing Ollama")
        try:
            installer_path.unlink()
        except OSError:
            pass
        refresh_windows_path()
        if success and command_exists("ollama"):
            ok("Ollama installed")
            ensure_ollama_running()
            write_status("Ollama", "done", "installed via direct installer")
            set_phase_state("Ollama", "done", "installed via direct installer")
            return
        fail("Ollama installation failed.", "Install Ollama manually from https://ollama.com and rerun the installer.")

    if IS_MAC:
        if command_exists("brew"):
            if not run_live(["brew", "install", "ollama"], "Installing Ollama via Homebrew"):
                fail("Ollama installation via Homebrew failed.")
        else:
            if not run_live(
                ["/bin/bash", "-c", "curl -fsSL https://ollama.com/install.sh | sh"],
                "Installing Ollama",
            ):
                fail("Ollama installation failed.")
        if command_exists("ollama"):
            ok("Ollama installed")
            ensure_ollama_running()
            write_status("Ollama", "done", "installed on macOS")
            set_phase_state("Ollama", "done", "installed on macOS")
            return
        fail("Ollama installation failed.")

    if IS_LINUX:
        if not run_live(
            ["/bin/bash", "-c", "curl -fsSL https://ollama.com/install.sh | sh"],
            "Installing Ollama",
        ):
            fail("Ollama installation failed.")
        if command_exists("ollama"):
            ok("Ollama installed")
            ensure_ollama_running()
            write_status("Ollama", "done", "installed on Linux")
            set_phase_state("Ollama", "done", "installed on Linux")
            return
        fail("Ollama installation failed.")


def ensure_model(provider: str, model_name: str) -> None:
    step(4, 5, "AI model")
    if is_cloud_provider(provider):
        info("Cloud mode selected, but the local baseline model is still required.")

    if not command_exists("ollama"):
        fail("Ollama is not available, so the local model cannot be installed.")

    if not ensure_ollama_running():
        fail("Ollama did not start, so the local model cannot be downloaded.")

    existing = subprocess.run(
        ["ollama", "show", model_name],
        cwd=str(SCRIPT_DIR),
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    was_present = existing.returncode == 0
    was_owned = model_is_owned(SCRIPT_DIR, model_name)
    expected_digest = ""
    if PACKAGED_INSTALL:
        expected_digest = str(load_windows_runtime_manifest()["model"].get("expected_digest", "")).lower()
    installed_digest = ollama_model_digest(model_name)
    if existing.returncode == 0 and (not expected_digest or installed_digest == expected_digest):
        if was_owned:
            record_owned_model(SCRIPT_DIR, model_name, installed_digest)
        else:
            record_preexisting_model(SCRIPT_DIR, model_name, installed_digest)
        ok(f"Model '{model_name}' is already installed")
        write_status("AI model", "done", f"{model_name} already installed")
        set_phase_state("AI model", "done", f"{model_name} already installed")
        return
    if existing.returncode == 0 and expected_digest:
        info(f"Updating local model '{model_name}' to the verified installer revision")

    if not run_live(["ollama", "pull", model_name], f"Downloading local model {model_name}"):
        fail(f"Could not download local model '{model_name}'. Run `ollama pull {model_name}` manually and rerun the installer.")

    verified = subprocess.run(
        ["ollama", "show", model_name],
        cwd=str(SCRIPT_DIR),
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    if verified.returncode != 0:
        fail(f"Local model '{model_name}' was downloaded but is not available to Ollama.")
    if expected_digest:
        installed_digest = ollama_model_digest(model_name)
        if installed_digest != expected_digest:
            fail(
                f"Local model '{model_name}' failed its integrity check.",
                f"Expected digest {expected_digest}; received {installed_digest or 'unknown'}.",
            )

    if not was_present or was_owned:
        record_owned_model(SCRIPT_DIR, model_name, installed_digest or ollama_model_digest(model_name))
    else:
        record_preexisting_model(SCRIPT_DIR, model_name, installed_digest or ollama_model_digest(model_name))

    ok(f"Model '{model_name}' is installed and available")
    write_status("AI model", "done", f"{model_name} installed and available")
    set_phase_state("AI model", "done", f"{model_name} installed and available")


def write_env(config: dict[str, str]) -> None:
    step(5, 5, "Configuration")
    timestamp = datetime.datetime.now().strftime("%Y-%m-%d %H:%M")
    sections = [
        "# ─────────────────────────────────────────",
        "#  MAESTRO  ·  Configuration",
        f"#  Generated by install.py on {timestamp}",
        "# ─────────────────────────────────────────",
        "",
    ]
    for provider_id, provider_def in PROVIDERS.items():
        kind = "cloud AI" if provider_def.get("kind") == "cloud" else "local AI"
        if provider_id == "ollama":
            kind += " — no internet needed"
        sections.append(f"# ── {provider_def.get('label', provider_id)}  ({kind})")
        env = provider_def.get("env", {})
        for field in ("api_key", "model", "base_url"):
            env_name = env.get(field)
            if env_name:
                sections.append(f"{env_name}={config.get(env_name, '')}")
        request = provider_def.get("request", {})
        for request_key, env_name in request.items():
            if request_key.endswith("_env") and isinstance(env_name, str):
                sections.append(f"{env_name}={config.get(env_name, '')}")
        for header in provider_def.get("headers", []):
            env_names = header.get("env", [])
            if isinstance(env_names, str):
                env_names = [env_names]
            if env_names:
                sections.append(f"{env_names[0]}={config.get(env_names[0], '')}")
        sections.append("")

    deepseek_ready = has_real_key(config.get("DEEPSEEK_API_KEY", ""))
    tutor_profile = "production" if deepseek_ready else "test"
    existing_token = load_env_values().get("MAESTRO_TUTOR_TOKEN", "").strip()
    tutor_token = existing_token or config.get("MAESTRO_TUTOR_TOKEN", "").strip()

    sections.extend([
        f"# ── Active AI provider: {', '.join(PROVIDERS)}",
        f"DEFAULT_PROVIDER={config['DEFAULT_PROVIDER']}",
        "",
        "# ── Showroom / production student tutor",
        "MAESTRO_ORCHESTRATOR=phase",
        "MAESTRO_AFFECT=on",
        f"MAESTRO_TUTOR_PROFILE={tutor_profile}",
        "MAESTRO_PRODUCTION_FAIL_CLOSED=true",
        "MAESTRO_STUDENT_OPENING=deterministic",
        "",
        "# ── Server port",
        f"PORT={config['PORT']}",
        f"MAESTRO_TUTOR_TOKEN={tutor_token}",
        "",
    ])
    env_text = "\n".join(sections)
    ENV_PATH.write_text(env_text, encoding="utf-8")
    ok(".env written")
    provider_name = PROVIDERS.get(config["DEFAULT_PROVIDER"], {}).get("label", config["DEFAULT_PROVIDER"])
    ok(f"Provider set to {provider_name}")
    write_status("Configuration", "done", f"provider={config['DEFAULT_PROVIDER']}")
    set_phase_state("Configuration", "done", f"provider={config['DEFAULT_PROVIDER']}")


def launch_maestro() -> None:
    handoff = "ready for graphical installer launch" if DEFER_LAUNCH else "handed off to start.py"
    write_status("Launch", "done", handoff)
    set_phase_state("Launch", "done", handoff)
    if DEFER_LAUNCH:
        ok("Installation engine completed; graphical installer will launch MAESTRO")
        return
    console.print()
    if not INTERACTIVE_OUTPUT:
        console.print(f"  {OK_MARK}  MAESTRO is installed and launching now")
        console.print()
        if IS_WINDOWS:
            ok("Future launches: double-click start.bat")
        else:
            ok("Future launches: run bash start.sh")
        subprocess.run([sys.executable, "start.py"], cwd=str(SCRIPT_DIR))
        return
    console.print(
        Panel(
            Text.from_markup(f"[bold green]{OK_MARK}  MAESTRO is installed and launching now[/bold green]"),
            border_style="green",
            padding=(1, 4),
        )
    )
    console.print()
    if IS_WINDOWS:
        ok("Future launches: double-click start.bat")
    else:
        ok("Future launches: run bash start.sh")

    subprocess.run([sys.executable, "start.py"], cwd=str(SCRIPT_DIR))


def main() -> None:
    if sys.version_info < MIN_PYTHON:
        fail(f"Python {MIN_PYTHON[0]}.{MIN_PYTHON[1]}+ is required.")

    if IS_WINDOWS and not PACKAGED_INSTALL and not is_windows_admin():
        fail(
            "Administrator privileges are required on Windows for the one-click installer.",
            'Run install.bat and approve the UAC prompt, or right-click install.bat and choose "Run as administrator".',
        )

    os.chdir(SCRIPT_DIR)
    refresh_windows_path()
    LOG_PATH.write_text("", encoding="utf-8")
    write_summary()
    log_environment_snapshot()
    write_status("install", "in-progress", "starting installer")
    banner()
    console.print()

    provider_hint = os.environ.get("MAESTRO_PROVIDER", "").strip().lower()
    provider_key = CLOUD_PROVIDER_ENV_KEYS.get(provider_hint)
    provider_key_env = f"MAESTRO_{provider_key}" if provider_key else None
    if provider_key_env and not os.environ.get(provider_key_env, "").strip():
        warn(f"Ignoring MAESTRO_PROVIDER={provider_hint} because {provider_key_env} is missing.")

    config, config_source = resolve_install_config()
    provider = config["DEFAULT_PROVIDER"]
    if config_source == "environment override":
        ok(f"Installer config: {provider} from environment")
    elif config_source == "existing .env":
        ok(f"Installer config: preserving existing {provider} configuration")
    else:
        ok("Provider: local Ollama (change to a cloud provider in the UI after install)")
    set_phase_state("Provider selection", "done", f"{provider} ({config_source})")
    console.print()

    ensure_node()
    ensure_dependencies()
    ensure_ollama(provider)
    ensure_model(provider, config["OLLAMA_MODEL"])
    write_env(config)
    write_status("install", "done", f"provider={provider}")
    launch_maestro()


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        append_log("Cancelled by user via KeyboardInterrupt")
        console.print("\n  [yellow]Cancelled by user.[/yellow]")
        raise SystemExit(0)
    except Exception as exc:
        append_log(f"UNHANDLED EXCEPTION {type(exc).__name__}: {exc}")
        for line in traceback.format_exc().splitlines():
            append_log(f"TRACE {line}")
        write_status("install", "blocked", f"unhandled exception: {type(exc).__name__}")
        raise
