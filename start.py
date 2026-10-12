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

from maestro_model_ownership import model_digest, record_owned_model

SCRIPT_DIR = Path(__file__).resolve().parent
ENV_PATH = SCRIPT_DIR / ".env"
LAUNCH_STATUS_PATH = SCRIPT_DIR / ".maestro-launch-status.txt"
LAUNCH_LOG_PATH = SCRIPT_DIR / ".maestro-launch.log"
SERVER_PID_PATH = SCRIPT_DIR / ".maestro-server.pid"
SERVER_LOG_PATH = SCRIPT_DIR / ".maestro-server.log"
OLLAMA_PID_PATH = SCRIPT_DIR / ".maestro-ollama.pid"
STOP_REQUEST_PATH = SCRIPT_DIR / ".maestro-stop-request"
PACKAGED_SETUP_PATH = SCRIPT_DIR / "Maestro Setup.exe"
PROVIDER_CATALOG_PATH = SCRIPT_DIR / "data" / "providers" / "llm.json"
PROVIDER_CATALOG = json.loads(PROVIDER_CATALOG_PATH.read_text(encoding="utf-8"))
PROVIDERS = {provider["id"]: provider for provider in PROVIDER_CATALOG["providers"]}
VERSION = "6.12.0"
DEFAULT_PORT = 3001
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


def prepend_windows_tool_paths() -> None:
    """Expose per-user tools installed during setup to a fresh launcher process."""
    if not IS_WINDOWS:
        return
    local_app_data = Path(os.environ.get("LOCALAPPDATA", ""))
    candidates = [
        local_app_data / "Programs" / "Ollama",
        SCRIPT_DIR / "runtime" / "ollama",
    ]
    runtime_root = SCRIPT_DIR / "runtime" / "ollama"
    if runtime_root.exists():
        candidates.extend(path.parent for path in runtime_root.rglob("ollama.exe"))
    existing = os.environ.get("PATH", "")
    os.environ["PATH"] = os.pathsep.join(
        [*(str(path) for path in candidates if path.is_dir()), existing]
    )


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
    return f"{base}/?{'&'.join(params)}"


def redact_launch_url(url: str) -> str:
    """Return a browser URL that is safe to print, log, or attach to a report."""
    try:
        parsed = urllib.parse.urlsplit(url)
        safe_query = urllib.parse.urlencode(
            [
                (key, value)
                for key, value in urllib.parse.parse_qsl(
                    parsed.query,
                    keep_blank_values=True,
                )
                if key.lower() != "tutor_token"
            ]
        )
        return urllib.parse.urlunsplit(
            (parsed.scheme, parsed.netloc, parsed.path, safe_query, parsed.fragment)
        )
    except (TypeError, ValueError):
        return re.sub(r"([?&])tutor_token=[^&#]*&?", r"\1", str(url)).rstrip("?&")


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
    if IS_WINDOWS and PACKAGED_SETUP_PATH.exists():
        write_launch_status("installer handoff", "in-progress", "launching MAESTRO Setup repair")
        return subprocess.run([str(PACKAGED_SETUP_PATH)], cwd=str(SCRIPT_DIR)).returncode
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

    ollama_process: Optional[subprocess.Popen] = None
    try:
        if IS_MAC:
            subprocess.run(
                ["open", "-a", "Ollama"],
                check=False,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
        ollama_process = subprocess.Popen(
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
            if ollama_process is not None and ollama_process.poll() is None:
                OLLAMA_PID_PATH.write_text(f"{ollama_process.pid}\n", encoding="utf-8")
                append_log(f"MAESTRO owns Ollama service pid={ollama_process.pid}")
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
    record_owned_model(SCRIPT_DIR, model_name, model_digest(model_name))
    ok(f"Local model is ready: {model_name}")
    return None


def find_listening_pids(port: int) -> List[int]:
    if IS_WINDOWS:
        result = subprocess.run(
            ["netstat", "-ano", "-p", "tcp"],
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
            # Windows `netstat` can emit localized/non-UTF bytes in process
            # metadata.  Only the ASCII address/state/PID fields are parsed;
            # replacement decoding keeps launcher startup fail-safe instead
            # of terminating before MAESTRO can start.
            text=True,
            encoding="utf-8",
            errors="replace",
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


def read_pid(path: Path) -> int:
    try:
        return int(path.read_text(encoding="utf-8").strip())
    except (FileNotFoundError, OSError, ValueError):
        return 0


def windows_process_details(pid: int) -> tuple[str, str]:
    if not IS_WINDOWS or pid <= 0:
        return "", ""
    script = (
        f"$p=Get-CimInstance Win32_Process -Filter \"ProcessId = {pid}\"; "
        "if ($p) { $p.Name; $p.CommandLine }"
    )
    result = subprocess.run(
        ["powershell.exe", "-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", script],
        stdout=subprocess.PIPE,
        stderr=subprocess.DEVNULL,
        text=True,
        check=False,
        creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
    )
    lines = result.stdout.splitlines()
    return (lines[0].strip(), " ".join(lines[1:]).strip()) if lines else ("", "")


def process_command(pid: int) -> tuple[str, str]:
    if IS_WINDOWS:
        return windows_process_details(pid)
    result = subprocess.run(
        ["ps", "-p", str(pid), "-o", "comm=", "-o", "args="],
        stdout=subprocess.PIPE,
        stderr=subprocess.DEVNULL,
        text=True,
        check=False,
    )
    line = result.stdout.strip()
    if not line:
        return "", ""
    fields = line.split(maxsplit=1)
    return fields[0], fields[1] if len(fields) > 1 else fields[0]


def process_is_maestro_server(pid: int) -> bool:
    name, command_line = process_command(pid)
    return name.lower() in {"node", "node.exe"} and "server.js" in command_line.lower()


def process_is_owned_ollama(pid: int) -> bool:
    name, command_line = process_command(pid)
    return name.lower() in {"ollama", "ollama.exe"} and bool(
        re.search(r"(^|\s)serve(?:\s|$)", command_line, re.IGNORECASE)
    )


def protected_process_pids() -> Set[int]:
    """Keep the active Stop command and its frozen launcher wrapper alive."""
    return {pid for pid in (os.getpid(), os.getppid()) if pid > 0}


def maestro_runtime_pids() -> List[int]:
    protected_pids = protected_process_pids()
    root_text = str(SCRIPT_DIR.resolve())
    if IS_WINDOWS:
        quoted_root = root_text.replace("'", "''")
        excluded = ",".join(str(pid) for pid in sorted(protected_pids))
        script = (
            f"$root='{quoted_root}'; $excluded=@({excluded}); "
            "$names=@('Maestro.exe','python.exe','pythonw.exe','node.exe'); "
            "Get-CimInstance Win32_Process | Where-Object { "
            "$_.ProcessId -notin $excluded -and $_.Name -in $names -and $_.CommandLine -and "
            "$_.CommandLine -like ('*' + $root + '*') } | Select-Object -ExpandProperty ProcessId"
        )
        result = subprocess.run(
            ["powershell.exe", "-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", script],
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
            text=True,
            check=False,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
        return sorted({int(line.strip()) for line in result.stdout.splitlines() if line.strip().isdigit()})

    result = subprocess.run(
        ["ps", "-eo", "pid=,args="],
        stdout=subprocess.PIPE,
        stderr=subprocess.DEVNULL,
        text=True,
        check=False,
    )
    pids: Set[int] = set()
    for line in result.stdout.splitlines():
        fields = line.strip().split(maxsplit=1)
        if len(fields) == 2 and fields[0].isdigit() and root_text in fields[1]:
            pid = int(fields[0])
            if pid not in protected_pids:
                pids.add(pid)
    return sorted(pids)


def stop_pid_tree(pid: int) -> bool:
    if pid <= 0 or pid in protected_process_pids():
        return False
    try:
        if IS_WINDOWS:
            result = subprocess.run(
                ["taskkill", "/PID", str(pid), "/T", "/F"],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                check=False,
                creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
            )
            return result.returncode == 0
        os.kill(pid, 15)
        return True
    except (OSError, subprocess.SubprocessError):
        return False


def stop_maestro(port: int) -> int:
    STOP_REQUEST_PATH.write_text(f"{time.strftime('%Y-%m-%d %H:%M:%S')}\n", encoding="utf-8")
    write_launch_status("shutdown", "in-progress", "stopping MAESTRO-owned processes")
    info("Stopping MAESTRO background processes...")

    stopped: Set[int] = set()
    server_pid = read_pid(SERVER_PID_PATH)
    runtime_pids = set(maestro_runtime_pids())
    server_pids = {
        pid for pid in {server_pid, *(pid for pid in find_listening_pids(port) if pid in runtime_pids)}
        if pid > 0 and pid != os.getpid() and process_is_maestro_server(pid)
    }
    for pid in sorted(server_pids):
        if stop_pid_tree(pid):
            stopped.add(pid)
            append_log(f"Stopped MAESTRO server pid={pid}")

    # Give a waiting launcher a moment to observe the deliberate server stop and
    # exit cleanly. Any stale or duplicated wrappers are then terminated below.
    deadline = time.monotonic() + 3
    while time.monotonic() < deadline and maestro_runtime_pids():
        time.sleep(0.2)
    for pid in maestro_runtime_pids():
        if stop_pid_tree(pid):
            stopped.add(pid)
            append_log(f"Stopped MAESTRO runtime pid={pid}")

    ollama_pid = read_pid(OLLAMA_PID_PATH)
    if ollama_pid and process_is_owned_ollama(ollama_pid):
        if stop_pid_tree(ollama_pid):
            stopped.add(ollama_pid)
            append_log(f"Stopped MAESTRO-owned Ollama pid={ollama_pid}")
    elif ollama_pid:
        append_log(f"Ignored stale Ollama ownership pid={ollama_pid}")

    remaining = set(maestro_runtime_pids())
    remaining.update(
        pid for pid in find_listening_pids(port)
        if pid != os.getpid() and process_is_maestro_server(pid)
    )
    if ollama_pid and process_is_owned_ollama(ollama_pid):
        remaining.add(ollama_pid)
    if remaining:
        details = "could not stop process IDs " + ", ".join(str(pid) for pid in sorted(remaining))
        warn(details)
        write_launch_status("shutdown", "blocked", details)
        return 1

    SERVER_PID_PATH.unlink(missing_ok=True)
    OLLAMA_PID_PATH.unlink(missing_ok=True)
    details = f"stopped {len(stopped)} process(es)" if stopped else "no MAESTRO process was running"
    ok("MAESTRO is fully stopped")
    write_launch_status("shutdown", "stopped", details)
    return 0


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
                    ["taskkill", "/PID", str(pid), "/T", "/F"],
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.DEVNULL,
                    check=False,
                )
            else:
                os.kill(pid, 9)
        except Exception:
            continue
    time.sleep(1)


def tail_file(path: Path, lines: int = 30) -> str:
    try:
        return "\n".join(path.read_text(encoding="utf-8", errors="replace").splitlines()[-lines:])
    except OSError:
        return ""


def wait_for_server(
    port: int,
    process: subprocess.Popen,
    timeout_seconds: int = 45,
) -> tuple[bool, str]:
    url = f"http://127.0.0.1:{port}/api/health"
    deadline = time.monotonic() + timeout_seconds
    while time.monotonic() < deadline:
        if http_ok(url, timeout=1):
            return True, ""
        return_code = process.poll()
        if return_code is not None:
            output = tail_file(SERVER_LOG_PATH)
            details = f"server exited with code {return_code}"
            if output:
                details += f": {output[-1200:]}"
            return False, details
        time.sleep(0.25)
    return False, f"timeout waiting for {url}"


def open_browser(url: str) -> bool:
    safe_url = redact_launch_url(url)
    if os.environ.get("MAESTRO_SUPPRESS_BROWSER") == "1":
        append_log(f"Browser launch suppressed for automated verification: {safe_url}")
        return True
    try:
        if webbrowser.open(url, new=2):
            return True
    except Exception as exc:
        append_log(f"Primary browser launch failed: {exc}")
    if IS_WINDOWS:
        try:
            os.startfile(url)
            return True
        except Exception as exc:
            append_log(f"Windows browser fallback failed: {exc}")
    warn(f"Could not open the browser automatically. Open {safe_url} yourself.")
    return False


def stop_process(process: subprocess.Popen) -> None:
    if process.poll() is not None:
        return
    try:
        process.terminate()
        process.wait(timeout=10)
    except Exception:
        try:
            process.kill()
            process.wait(timeout=5)
        except Exception:
            pass


def wait_for_replacement_server(
    port: int,
    previous_pid: int,
    timeout_seconds: int = 15,
) -> bool:
    """Treat a deliberate second launch as a clean handoff, not a crash."""
    deadline = time.monotonic() + timeout_seconds
    health_url = f"http://127.0.0.1:{port}/api/health"
    while time.monotonic() < deadline:
        try:
            replacement_pid = int(SERVER_PID_PATH.read_text(encoding="utf-8").strip())
        except (OSError, ValueError):
            replacement_pid = previous_pid
        if replacement_pid != previous_pid and http_ok(health_url, timeout=1):
            append_log(
                f"Server process {previous_pid} handed off cleanly to replacement {replacement_pid}"
            )
            return True
        time.sleep(0.25)
    return False


def start_server(port: int, env_values: Dict[str, str]) -> int:
    info("Starting MAESTRO server...")
    server_env = build_server_env(env_values)
    profile = server_env.get("MAESTRO_TUTOR_PROFILE", "test")
    if profile == "production":
        ok("Production tutor: DeepSeek (student URLs use production profile automatically)")
    write_launch_status("server", "in-progress", f"starting on port {port} profile={profile}")
    popen_kwargs: Dict[str, int] = {}
    if IS_WINDOWS:
        popen_kwargs["creationflags"] = getattr(subprocess, "CREATE_NO_WINDOW", 0)
    try:
        server_log = SERVER_LOG_PATH.open("w", encoding="utf-8")
        process = subprocess.Popen(
            ["node", "server.js"],
            cwd=str(SCRIPT_DIR),
            env=server_env,
            stdout=server_log,
            stderr=subprocess.STDOUT,
            **popen_kwargs,
        )
        server_log.close()
    except OSError as exc:
        warn(f"Could not start Node.js: {exc}")
        write_launch_status("server", "blocked", str(exc))
        return 1

    SERVER_PID_PATH.write_text(f"{process.pid}\n", encoding="utf-8")
    try:
        ready, failure = wait_for_server(port, process)
        if not ready:
            warn("MAESTRO server did not start.")
            if failure:
                warn(failure)
            write_launch_status(
                "server",
                "blocked",
                failure or f"could not start http://127.0.0.1:{port}",
            )
            stop_process(process)
            return process.returncode if process.returncode not in (None, 0) else 1

        # The server may generate and persist a tutor token during first boot.
        # Reload .env only after readiness so the authenticated owner controls are
        # available immediately without coupling provider choice to partner mode.
        url = launch_url(port, load_env())
        safe_url = redact_launch_url(url)
        if not open_browser(url):
            details = f"browser did not open automatically; open {safe_url}"
            write_launch_status("browser", "blocked", details)
            stop_process(process)
            return 1

        if not open_browser(url):
            details = f"browser did not open automatically; open {url}"
            write_launch_status("browser", "blocked", details)
            stop_process(process)
            return 1

        print()
        ok(f"MAESTRO is running at {url}")
        write_launch_status("server", "running", url)
        if os.environ.get("MAESTRO_EXIT_AFTER_READY") == "1":
            stop_process(process)
            return 0

        print("  Your browser should open automatically.")
        print("  Keep this window open while using MAESTRO.")
        print("  Press Ctrl+C to stop the server.")
        print()
        ok(f"MAESTRO is running at {safe_url}")
        write_launch_status("server", "running", safe_url)
        if os.environ.get("MAESTRO_EXIT_AFTER_READY") == "1":
            stop_process(process)
            return 0

        print("  Your browser should open automatically.")
        print("  Keep this window open while using MAESTRO.")
        print("  Press Ctrl+C to stop the server.")
        print()
        try:
            return_code = process.wait()
            if STOP_REQUEST_PATH.exists():
                append_log(f"Server process {process.pid} stopped by an explicit shutdown request")
                return 0
            if return_code and wait_for_replacement_server(port, process.pid):
                return 0
            return return_code
        except KeyboardInterrupt:
            print()
            warn("Stopping MAESTRO...")
            write_launch_status("server", "stopping", "keyboard interrupt")
            stop_process(process)
            return 0
    finally:
        try:
            if SERVER_PID_PATH.read_text(encoding="utf-8").strip() == str(process.pid):
                SERVER_PID_PATH.unlink(missing_ok=True)
        except OSError:
            pass


def main() -> int:
    prepend_windows_tool_paths()
    if "--stop" in sys.argv[1:]:
        env_values = load_env()
        # The isolated packaged launch uses the caller's reserved port. Stop
        # must check that same port, never the normal installation's port.
        if os.environ.get("MAESTRO_LAUNCH_SELF_TEST") == "1":
            env_values["PORT"] = os.environ.get("PORT", str(DEFAULT_PORT))
        return stop_maestro(parse_port(env_values.get("PORT")))

    STOP_REQUEST_PATH.unlink(missing_ok=True)
    LAUNCH_LOG_PATH.write_text("", encoding="utf-8")
    log_environment_snapshot()
    write_launch_status("launcher", "in-progress", "starting launcher")
    banner()
    if os.environ.get("MAESTRO_LAUNCH_SELF_TEST") == "1":
        env_values = {"PORT": os.environ.get("PORT", str(DEFAULT_PORT))}
        port = parse_port(env_values["PORT"])
        write_launch_status("launcher", "in-progress", "installed launch self-test")
        stop_existing_server(port)
        return start_server(port, env_values)

    setup_result = ensure_setup()
    if setup_result is not None:
        return setup_result

    env_values = load_env()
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
