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
import urllib.request
from pathlib import Path
from typing import Optional, Sequence, Tuple, Union

SCRIPT_DIR = Path(__file__).resolve().parent
ENV_PATH = SCRIPT_DIR / ".env"
VERSION = "6.3.2"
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


def banner() -> None:
    console.clear()
    console.print()
    title = "M A E S T R O   ·   One-Click Installer"
    subtitle = f"Shared install engine  ·  Windows / macOS / Linux  ·  v{VERSION}"
    console.print(
        Panel(
            Text.from_markup(f"[bold]{title}[/bold]\n{subtitle}"),
            border_style="cyan",
            padding=(1, 4),
        )
    )
    console.print()


def step(number: int, total: int, label: str) -> None:
    console.print()
    console.print(f"  [bold cyan]▶  Step {number}/{total}[/bold cyan]  —  {label}")


def info(message: str) -> None:
    console.print(f"     •  {message}")


def ok(message: str) -> None:
    console.print(f"     [green]✓[/green]  {message}")


def warn(message: str) -> None:
    console.print(f"     [yellow]![/yellow]  {message}")


def fail(message: str, details: Optional[str] = None) -> None:
    console.print(f"     [red]✗  ERROR:[/red]  {message}")
    if details:
        for line in details.strip().splitlines()[-8:]:
            console.print(f"        {line}")
    raise SystemExit(1)


def command_exists(name: str) -> bool:
    return shutil.which(name) is not None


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
            if success:
                refresh_windows_path()
                version = read_stdout(["node", "--version"])
                if version:
                    ok(f"Node.js {version} installed")
                    return
            warn("winget Node.js install did not complete cleanly. Falling back to MSI.")
            if output:
                info(output.splitlines()[-1])

        msi_path = Path(tempfile.gettempdir()) / "maestro-node.msi"
        info("Downloading Node.js installer…")
        urllib.request.urlretrieve(
            "https://nodejs.org/dist/v20.11.1/node-v20.11.1-x64.msi",
            msi_path,
        )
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
            return
        fail("Node.js installation failed.")

    fail("Unsupported platform for Node.js installation.")


def ensure_dependencies() -> None:
    step(2, 5, "Project dependencies")
    success, output = run_capture(["npm", "install", "--silent"], "Running npm install", timeout=1800)
    if success:
        ok("npm dependencies installed")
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
        return

    if command_exists("ollama"):
        ok("Ollama is already installed")
        if ensure_ollama_running():
            return
        warn("Ollama installed but did not answer immediately. Continuing.")
        return

    if IS_WINDOWS:
        if command_exists("winget"):
            success, output = run_capture(
                [
                    "winget",
                    "install",
                    "--id",
                    "Ollama.Ollama",
                    "--accept-source-agreements",
                    "--accept-package-agreements",
                    "--silent",
                    "-e",
                ],
                "Installing Ollama via winget",
                timeout=1800,
            )
            if success:
                refresh_windows_path()
                if command_exists("ollama"):
                    ok("Ollama installed")
                    ensure_ollama_running()
                    return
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
            return
        fail("Ollama installation failed.")


def ensure_model(provider: str) -> None:
    step(4, 5, f"AI model ({OLLAMA_MODEL})")
    if provider == "xai":
        ok("Cloud mode selected — local model skipped")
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
        return

    info(f"Pulling local model {OLLAMA_MODEL}. This can take several minutes.")
    if not run_live(["ollama", "pull", OLLAMA_MODEL], f"Downloading {OLLAMA_MODEL}"):
        fail("Model download failed.", f"Run `ollama pull {OLLAMA_MODEL}` manually after fixing Ollama.")
    ok("Local model downloaded")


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


def launch_maestro() -> None:
    console.print()
    console.print(
        Panel(
            Text.from_markup("[bold green]✓  MAESTRO is installed and launching now[/bold green]"),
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

    os.chdir(SCRIPT_DIR)
    banner()
    console.print("  [bold white]One question only:[/bold white] paste your xAI key, or press Enter for local Ollama.")
    console.print()
    api_key = console.input(
        "  [bold yellow]x.ai API Key[/bold yellow] (press Enter for local Ollama + qwen3.5:9b): "
    ).strip()
    provider = "xai" if api_key else "ollama"
    console.print()
    if provider == "xai":
        ok("Cloud mode selected")
    else:
        ok("Local mode selected")

    ensure_node()
    ensure_dependencies()
    ensure_ollama(provider)
    ensure_model(provider)
    write_env(api_key, provider)
    launch_maestro()


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        console.print("\n  [yellow]Cancelled by user.[/yellow]")
        raise SystemExit(0)
