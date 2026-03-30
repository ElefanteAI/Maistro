#!/usr/bin/env python3
from __future__ import annotations

import datetime
import os
import platform
import shutil
import subprocess
import sys
import tempfile
import time
import traceback
import urllib.request
from pathlib import Path
from typing import Optional, Sequence, Tuple, Union

SCRIPT_DIR = Path(__file__).resolve().parent
ENV_PATH = SCRIPT_DIR / ".env"
STATUS_PATH = SCRIPT_DIR / ".maestro-install-status.txt"
SUMMARY_PATH = SCRIPT_DIR / ".maestro-install-summary.txt"
LOG_PATH = SCRIPT_DIR / ".maestro-install.log"
VERSION = "6.5.0"
PORT = 3001
OLLAMA_MODEL = "qwen3.5:9b"
MIN_PYTHON = (3, 8)

IS_WINDOWS = os.name == "nt"
IS_MAC = sys.platform == "darwin"
IS_LINUX = sys.platform.startswith("linux")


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


def _ensure_rich() -> None:
    try:
        import rich  # noqa: F401
        return
    except Exception:
        pass

    _ensure_pip()
    subprocess.run(
        [sys.executable, "-m", "pip", "install", "--upgrade", "pip"],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    subprocess.run(
        [sys.executable, "-m", "pip", "install", "rich", "--quiet"],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )


_ensure_rich()

from rich.console import Console
from rich.panel import Panel
from rich.text import Text

console = Console()
INTERACTIVE_OUTPUT = bool(getattr(console.file, "isatty", lambda: False)())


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
    f"AI model ({OLLAMA_MODEL})",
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
    append_log(f"env_MAESTRO_XAI_API_KEY_present={bool(os.environ.get('MAESTRO_XAI_API_KEY'))}")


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


def provider_from_environment() -> tuple[Optional[str], str]:
    api_key = os.environ.get("MAESTRO_XAI_API_KEY", "").strip()
    provider_hint = os.environ.get("MAESTRO_PROVIDER", "").strip().lower()

    if api_key:
        return api_key, "xai"

    if provider_hint == "xai":
        # Key missing — signal that we need to prompt for it
        return None, "xai"

    if provider_hint == "ollama":
        return "", "ollama"

    return None, ""


def choose_provider() -> tuple[str, str]:
    env_api_key, env_provider = provider_from_environment()

    # Fully resolved from environment (key present, or ollama chosen)
    if env_api_key is not None:
        if env_provider == "xai":
            ok("Provider selected from environment: xAI Grok")
            set_phase_state("Provider selection", "done", "xai from environment")
            return env_api_key, "xai"
        ok("Provider selected from environment: local Ollama")
        set_phase_state("Provider selection", "done", "ollama from environment")
        return "", "ollama"

    # Need interactive input (either no env var, or xai requested without key)
    if not sys.stdin.isatty():
        if env_provider == "xai":
            fail(
                "MAESTRO_PROVIDER=xai requires MAESTRO_XAI_API_KEY in non-interactive mode.",
                "Set MAESTRO_XAI_API_KEY to a real xAI key, or run install.bat in a visible terminal.",
            )
        fail(
            "Installer requires a visible terminal for the provider question.",
            "Re-run install.bat in a visible terminal, or set MAESTRO_PROVIDER=ollama, or set MAESTRO_XAI_API_KEY before launching the installer.",
        )

    if env_provider == "xai":
        info("MAESTRO_PROVIDER=xai set — please provide your API key.")

    console.print(
        Panel(
            Text.from_markup(
                "[bold white]One question only[/bold white]\n"
                "Paste your xAI key for cloud mode, or press Enter for local Ollama.\n"
                f"Local mode downloads about 8 GB total including the {OLLAMA_MODEL} model."
            ),
            border_style="yellow",
            padding=(1, 2),
        )
    )
    console.print()
    api_key = console.input(
        "  [bold yellow]x.ai API Key[/bold yellow] (press Enter for local Ollama + qwen3.5:9b): "
    ).strip()

    if env_provider == "xai" and not api_key:
        fail(
            "xAI provider was requested but no API key was entered.",
            "Provide a valid x.ai API key, or set MAESTRO_PROVIDER=ollama for local mode.",
        )

    provider = "xai" if api_key else "ollama"
    set_phase_state("Provider selection", "done", provider)
    return api_key, provider


def command_exists(name: str) -> bool:
    return shutil.which(name) is not None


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

    os.environ["PATH"] = f"{machine_path};{user_path}"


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
    if provider == "xai":
        ok("Cloud mode selected — local AI runtime skipped")
        write_status("Ollama", "done", "skipped in cloud mode")
        set_phase_state("Ollama", "done", "skipped in cloud mode")
        return

    if command_exists("ollama"):
        ok("Ollama is already installed")
        if ensure_ollama_running():
            write_status("Ollama", "done", "already installed and running")
            set_phase_state("Ollama", "done", "already installed and running")
            return
        warn("Ollama installed but did not answer immediately. Continuing.")
        write_status("Ollama", "done", "installed but startup still pending")
        set_phase_state("Ollama", "done", "installed but startup still pending")
        return

    if IS_WINDOWS:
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


def ensure_model(provider: str) -> None:
    step(4, 5, f"AI model ({OLLAMA_MODEL})")
    if provider == "xai":
        ok("Cloud mode selected — local model skipped")
        write_status(f"AI model ({OLLAMA_MODEL})", "done", "skipped in cloud mode")
        set_phase_state(f"AI model ({OLLAMA_MODEL})", "done", "skipped in cloud mode")
        return

    if not command_exists("ollama"):
        fail("Ollama is not available, so the local model cannot be installed.")

    if not ensure_ollama_running():
        fail("Ollama did not start, so the local model cannot be downloaded.")

    existing = subprocess.run(
        ["ollama", "show", OLLAMA_MODEL],
        cwd=str(SCRIPT_DIR),
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    if existing.returncode == 0:
        ok(f"Model '{OLLAMA_MODEL}' is already installed")
        write_status(f"AI model ({OLLAMA_MODEL})", "done", "already installed")
        set_phase_state(f"AI model ({OLLAMA_MODEL})", "done", "already installed")
        return

    info(f"Starting background download of {OLLAMA_MODEL} — server will not wait.")
    try:
        popen_kwargs: dict = {
            "stdout": subprocess.DEVNULL,
            "stderr": subprocess.DEVNULL,
        }
        if IS_WINDOWS:
            popen_kwargs["creationflags"] = getattr(subprocess, "CREATE_NO_WINDOW", 0)
        subprocess.Popen(["ollama", "pull", OLLAMA_MODEL], **popen_kwargs)
        ok(f"'{OLLAMA_MODEL}' downloading in background — available shortly after server starts")
    except Exception as exc:
        warn(f"Could not start model download: {exc}. Run `ollama pull {OLLAMA_MODEL}` manually.")
    write_status(f"AI model ({OLLAMA_MODEL})", "done", "downloading in background")
    set_phase_state(f"AI model ({OLLAMA_MODEL})", "done", "downloading in background")


def write_env(api_key: str, provider: str) -> None:
    step(5, 5, "Configuration")
    timestamp = datetime.datetime.now().strftime("%Y-%m-%d %H:%M")
    env_text = f"""# ─────────────────────────────────────────
#  MAESTRO  ·  Configuration
#  Generated by install.py on {timestamp}
# ─────────────────────────────────────────

# ── xAI / Grok  (cloud AI)
#    Get your key at: https://console.x.ai
XAI_API_KEY={api_key or 'placeholder'}
XAI_MODEL=grok-4-1-fast-reasoning
XAI_BASE_URL=https://api.x.ai/v1

# ── Ollama  (local AI — no internet needed)
OLLAMA_BASE_URL=http://127.0.0.1:11434
OLLAMA_MODEL={OLLAMA_MODEL}

# ── Active AI provider: 'xai' or 'ollama'
DEFAULT_PROVIDER={provider}

# ── Server port
PORT={PORT}
"""
    ENV_PATH.write_text(env_text, encoding="utf-8")
    ok(".env written")
    if provider == "xai":
        ok("Provider set to xAI Grok")
    else:
        ok("Provider set to local Ollama")
    write_status("Configuration", "done", f"provider={provider}")
    set_phase_state("Configuration", "done", f"provider={provider}")


def launch_maestro() -> None:
    write_status("Launch", "in-progress", "starting MAESTRO")
    set_phase_state("Launch", "in-progress", "starting MAESTRO")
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

    if IS_WINDOWS and not is_windows_admin():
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
    # Provider is configured in the UI after install — no terminal question.
    # Still honour env vars so CI / automation can pre-set the provider.
    env_api_key, env_provider = provider_from_environment()
    if env_api_key is not None and env_provider:
        api_key, provider = env_api_key, env_provider
        ok(f"Provider from environment: {provider}")
    else:
        api_key, provider = "", "ollama"
        ok("Provider: local Ollama (change to xAI in the UI after install)")
    set_phase_state("Provider selection", "done", f"{provider} (auto)")
    console.print()

    ensure_node()
    ensure_dependencies()
    ensure_ollama(provider)
    ensure_model(provider)
    write_env(api_key, provider)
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
