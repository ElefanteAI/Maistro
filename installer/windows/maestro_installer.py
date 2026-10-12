#!/usr/bin/env python3
from __future__ import annotations

import importlib.util
import json
import os
import platform
import re
import shutil
import socket
import subprocess
import sys
import tempfile
import threading
import time
import traceback
import urllib.request
import webbrowser
from pathlib import Path

import tkinter as tk
from tkinter import messagebox, ttk

from maestro_model_ownership import model_digest, read_model_records, valid_model_name


PRODUCT = "MAESTRO"
PUBLISHER = "LUMIA&SUBIABRE"
COPYRIGHT = "© 2026 LUMIA&SUBIABRE"
INSTALL_SCOPE = "current-user"
INK = "#17211D"
MUTED = "#65716B"
FOREST = "#0D5C4C"
FOREST_DARK = "#08483C"
PAPER = "#FAF8F2"
WHITE = "#FFFFFF"
SOFT = "#EDF1EE"
LINE = "#D9DFDB"
PHASE_PROGRESS = {
    "install": 4,
    "Provider selection": 8,
    "Node.js": 20,
    "Project dependencies": 34,
    "Ollama": 56,
    "AI model": 82,
    "Configuration": 95,
    "Launch": 100,
}
PHASE_END_PROGRESS = {
    "install": 7,
    "Provider selection": 19,
    "Node.js": 33,
    "Project dependencies": 55,
    "Ollama": 80,
    "Configuration": 99,
    "Launch": 100,
}
STAGE_PHASE_INDEX = {
    "install": 0,
    "Provider selection": 1,
    "Node.js": 1,
    "Project dependencies": 2,
    "Ollama": 3,
    "AI model": 4,
    "Configuration": 5,
    "Launch": 5,
}
STAGE_LABELS = (
    "Prepare",
    "Runtime",
    "Lesson library",
    "Local engine",
    "AI model",
    "Finish",
)

PHASE_STORIES = {
    "install": (
        "Preparing a clean desk",
        "Checking for an earlier MAESTRO, closing only its own processes, and preserving your settings.",
    ),
    "Provider selection": (
        "Choosing the private route",
        "Local Ollama is the default. The tutoring model runs on this computer unless you later choose a cloud provider.",
    ),
    "Node.js": (
        "Setting the foundation",
        "The bundled runtime carries MAESTRO from setup to your browser. No technical configuration is required.",
    ),
    "Project dependencies": (
        "Placing the lesson library",
        "Source-backed problems, diagrams, concept graphs, tutoring prompts, and safety checks are moving into place.",
    ),
    "Ollama": (
        "Starting the local engine",
        "Ollama provides the private model service on this computer. No cloud account is required.",
    ),
    "AI model": (
        "One caffè in Rome",
        "The 4.34 GB local model is the longest download. Keep this window open; unlike Rome, it should be ready today.",
    ),
    "Configuration": (
        "Keeping the classroom yours",
        "Local settings are written for this Windows account. A repair preserves your provider settings and local summaries.",
    ),
    "Launch": (
        "Ecco fatto",
        "MAESTRO is verifying the local server. The Student View will open automatically when it is ready.",
    ),
}

FAQ_SECTIONS = (
    (
        "Start here",
        "A tutor for reasoning, not answer delivery",
        "MAESTRO guides a student through source-backed Québec CST mathematics by asking one bounded question at a time. "
        "The current bank contains {cartridge_count} Secondary 3 and 4 problems. It is a research prototype for testing "
        "tutoring guardrails—not a gradebook, an answer generator, or a replacement for professional judgment.",
    ),
    (
        "The learning loop",
        "The model chooses the words. The graph owns the proof.",
        "Each cartridge defines the problem, diagram, dependency-ordered concepts, accepted evidence, known misconceptions, "
        "recovery scaffolds, and leakage rules. On every turn MAESTRO classifies the learner's move, verifies evidence, "
        "advances only server-owned concept states, asks for one next action, and checks the graph again. Valid downstream "
        "work is held until its prerequisite is ready, so a student is not asked to repeat sound reasoning.",
    ),
    (
        "Tutor View",
        "See the teaching decision—not merely a score",
        "The MAESTRO Lens makes the live session legible to an experienced tutor: what the student demonstrated, why this "
        "teaching move was chosen, and what to watch next. Tutor View also offers concept focus, interventions, private "
        "notes, pause and resume, local session history, topic rollups, and a report export. The signals support a debrief; "
        "they are not school marks or predictions about a learner.",
    ),
    (
        "Evidence",
        "What has actually been measured",
        "Source checks, automated mathematics checks, student-persona lessons, and Windows installation tests provide "
        "different kinds of evidence. They do not replace a tutoring expert's judgment or prove every possible interaction. "
        "Use the report supplied with this exact build for its tested model, lesson coverage, and known limitations. "
        "Historical tests of another model or build do not qualify this one.",
    ),
    (
        "Personas & recovery",
        "Test difficult behaviour without labelling students",
        "MAESTRO was iterated through repeated automated sessions that model low participation, typical progress, "
        "challenge-seeking, disengagement, notation pressure, persistent misconceptions, and answer fishing. Each observed "
        "pattern is used to strengthen how the tutor re-opens participation, escalates a three-tier scaffold, corrects a "
        "misconception, protects the answer, and avoids repetition loops. These personas are test probes—not labels or "
        "predictions about a real student.",
    ),
    (
        "Privacy",
        "Local means local by default",
        "New installs use Ollama through 127.0.0.1. Active chat state stays in server memory. Optional history snapshots keep "
        "counters, concept states, and content-free events—not student message text. Selecting a cloud provider later is an "
        "explicit choice and sends prompts to that provider under its terms. Tutor-only views are protected by a local token.",
    ),
    (
        "Québec context",
        "Tailored to the mathematics context—independent of government",
        "Problem structure and topic coverage draw from public Québec secondary mathematics programs and examination "
        "materials. MAESTRO reinforces mathematical reasoning and competency-oriented practice for Secondary 3 and 4 CST. "
        "It is independent and is not endorsed by the Gouvernement du Québec. English is the current production slice; "
        "qualified human review is still required before a French production claim.",
    ),
    (
        "Install & repair",
        "A clean classroom, even after an older build",
        "Setup installs for this Windows account, checks registered and previous install locations, stops only MAESTRO-owned "
        "launcher and server processes, and repairs files in place. It preserves .env and optional counter-only session summaries. "
        "To close MAESTRO completely at any time, open Windows Start and choose Stop MAESTRO; repair and uninstall run the same "
        "shutdown automatically, including an Ollama service only when MAESTRO started it. "
        "If an old empty session appears, choose New session; MAESTRO rotates away from that phantom snapshot and starts fresh. "
        "For diagnosis, read .maestro-setup.log first, then .maestro-installer-engine.log or .maestro-launch.log.",
    ),
    (
        "First model download",
        "Why the first install takes time",
        "Gemma 4 E2B IT QAT is approximately 4.34 GB. It is compact enough for edge-class hardware while this prototype targets "
        "modern Windows PCs and shared computer rooms. The installer downloads and verifies it before launch. Consider it a "
        "caffè freddo in Rome: a brief pause, and the model remains at your table for later sessions.",
    ),
)

PHASE_STORIES = {
    "install": (
        "A private classroom is taking shape.",
        "Every application file is verified before it moves into your Windows account.",
    ),
    "Provider selection": (
        "Choosing the quiet route.",
        "Local Ollama is the default: the tutor and its conversations stay on this computer.",
    ),
    "Node.js": (
        "Laying the rails.",
        "The bundled runtime carries MAESTRO from the installer to your browser—no technical setup required.",
    ),
    "Project dependencies": (
        "Unpacking the lesson room.",
        "Problems, diagrams, Socratic prompts, concept graphs, and safety checks are moving into place.",
    ),
    "Ollama": (
        "Introducing MAESTRO to its local engine.",
        "No cloud passport required. Ollama lets the prototype reason on this machine.",
    ),
    "AI model": (
        "A caffè freddo in Rome.",
        "This is the longest step: a compact local model is arriving. Rome was not built in a day; "
        "your private tutor should take considerably less.",
    ),
    "Configuration": (
        "Locking the classroom door.",
        "Local settings are written for this Windows account. Existing settings survive a repair.",
    ),
    "Launch": (
        "Ecco fatto.",
        "MAESTRO is checking the local server, then it will open the student workspace in your browser.",
    ),
}

INSTALL_FAQ_TEMPLATE = """WHY DOES THE MODEL TAKE TIME?
The recommended local model is approximately 5.6 GB. It is intentionally compact for edge-class hardware, while this prototype targets modern Windows PCs and shared computer rooms. Think of this step as a caffè freddo in Rome: unhurried, local, and worth letting it finish.

WHAT STAYS PRIVATE?
New installs use Ollama locally. MAESTRO binds to this computer, keeps active sessions in memory, and does not store student message text in its optional session summaries. If a tutor deliberately selects a cloud provider later, prompts are sent to that provider under its own terms.

WHAT IS THE MAESTRO CORE?
The model writes the tutoring language, but it does not decide mastery. Server-owned evidence checks move the student through a cartridge-defined concept graph. Guardrails check answer leakage, unsupported claims, misconceptions, disengagement, and repeated stalls.

HOW IS IT TESTED?
The current bank contains {cartridge_count} source-cleared problems. Deterministic English/French checks probe correct and incorrect evidence, graph order, answer fishing, notation pressure, persistent misconceptions, and simulated lazy, normal, and challenger students. Persona runs are diagnostic evidence—not a grade or a promise that every student behaves the same way.

WHAT DO THE TUTOR METRICS MEAN?
Tutor View reports mastery evidence, productive and idle turns, stall streaks, interventions, leakage blocks, and tutor/graph desynchronization. These are session signals for reflection and support; they are not school marks.

WHY QUÉBEC?
Topic coverage and problem structure draw from public Québec secondary mathematics program and examination materials. MAESTRO is an independent prototype and is not affiliated with or endorsed by the Gouvernement du Québec.

WHERE DO I START?
Use Student View to work through a problem. The local owner can switch to Tutor View for live KPIs, session history, private notes, and a downloadable report. Open FAQ inside MAESTRO at any time.
"""


def bundled_root() -> Path:
    return Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parent))


def payload_root() -> Path:
    return bundled_root() / "payload"


def asset_path(name: str) -> Path:
    return bundled_root() / "assets" / name


def default_install_root() -> Path:
    local = os.environ.get("LOCALAPPDATA") or str(Path.home() / "AppData" / "Local")
    return Path(local) / "Programs" / "Maestro"


def append_log(message: str) -> None:
    path = default_install_root() / ".maestro-setup.log"
    try:
        path.parent.mkdir(parents=True, exist_ok=True)
        with path.open("a", encoding="utf-8") as handle:
            handle.write(f"[{time.strftime('%Y-%m-%d %H:%M:%S')}] {message}\n")
    except OSError:
        # Diagnostics must never be able to stop installation or repair.
        pass


def host_architecture() -> str:
    return "arm64" if platform.machine().lower() in {"arm64", "aarch64"} else "x64"


def load_payload_manifest() -> dict:
    return json.loads((payload_root() / "payload-manifest.json").read_text(encoding="utf-8"))


def prepend_runtime_paths(root: Path) -> None:
    ollama_root = root / "runtime" / "ollama"
    ollama_dirs = [path.parent for path in ollama_root.rglob("ollama.exe")] if ollama_root.exists() else []
    paths = [root / "runtime" / "node", ollama_root, *ollama_dirs]
    os.environ["PATH"] = os.pathsep.join([
        *(str(path) for path in paths if path.exists()),
        os.environ.get("PATH", ""),
    ])


def frozen_child_environment() -> dict[str, str]:
    environment = os.environ.copy()
    environment["PYINSTALLER_RESET_ENVIRONMENT"] = "1"
    return environment


def install_roots(target: Path) -> list[Path]:
    roots = {target.resolve()}
    if os.name != "nt":
        return sorted(roots, key=lambda item: str(item).lower())
    try:
        import winreg

        with winreg.OpenKey(
            winreg.HKEY_CURRENT_USER,
            r"Software\Microsoft\Windows\CurrentVersion\Uninstall\Maestro",
        ) as key:
            value, _ = winreg.QueryValueEx(key, "InstallLocation")
            if value:
                roots.add(Path(value).resolve())
    except (FileNotFoundError, OSError):
        pass
    return sorted(roots, key=lambda item: str(item).lower())


def stop_pid(pid: int, label: str) -> bool:
    if pid <= 0 or pid == os.getpid():
        return False
    result = subprocess.run(
        ["taskkill", "/PID", str(pid), "/T", "/F"],
        creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        check=False,
    )
    if result.returncode == 0:
        append_log(f"UPGRADE stopped {label} pid={pid}")
        return True
    append_log(f"UPGRADE pid={pid} was already gone ({label})")
    return False


def previous_runtime_pids(root: Path) -> list[int]:
    if os.name != "nt":
        return []
    root_text = str(root.resolve()).replace("'", "''")
    script = (
        "$root='"
        + root_text
        + "'; $names=@('Maestro.exe','python.exe','pythonw.exe','node.exe'); "
        "Get-CimInstance Win32_Process | "
        "Where-Object { $_.Name -in $names -and $_.CommandLine -and "
        "$_.CommandLine -like ('*' + $root + '*') } | "
        "Select-Object -ExpandProperty ProcessId"
    )
    result = subprocess.run(
        ["powershell.exe", "-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", script],
        creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        stdout=subprocess.PIPE,
        stderr=subprocess.DEVNULL,
        text=True,
        check=False,
    )
    return sorted({int(line.strip()) for line in result.stdout.splitlines() if line.strip().isdigit()})


def request_installed_stop(root: Path) -> bool:
    launcher = root / "Maestro.exe"
    start_engine = root / "start.py"
    if not launcher.is_file() or not start_engine.is_file():
        return False
    try:
        if "def stop_maestro" not in start_engine.read_text(encoding="utf-8", errors="replace"):
            append_log(f"UPGRADE found legacy launcher at {root}; using process-discovery shutdown")
            return False
    except OSError as exc:
        append_log(f"UPGRADE could not inspect launcher engine at {root}: {exc}")
        return False
    environment = frozen_child_environment()
    environment["MAESTRO_SUPPRESS_STOP_CONFIRMATION"] = "1"
    try:
        result = subprocess.run(
            [str(launcher), "--stop"],
            cwd=str(root),
            env=environment,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            timeout=30,
            check=False,
        )
        append_log(f"UPGRADE requested installed shutdown at {root}; exit={result.returncode}")
        return result.returncode == 0
    except (OSError, subprocess.SubprocessError) as exc:
        append_log(f"UPGRADE installed shutdown request failed at {root}: {exc}")
        return False


def recorded_ollama_pid(root: Path) -> int:
    try:
        pid = int((root / ".maestro-ollama.pid").read_text(encoding="utf-8").strip())
    except (FileNotFoundError, OSError, ValueError):
        return 0
    script = (
        f"$p=Get-CimInstance Win32_Process -Filter \"ProcessId = {pid}\"; "
        "if ($p -and $p.Name -eq 'ollama.exe' -and $p.CommandLine -match '(?i)(^|\\s)serve(\\s|$)') { $p.ProcessId }"
    )
    result = subprocess.run(
        ["powershell.exe", "-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", script],
        creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        stdout=subprocess.PIPE,
        stderr=subprocess.DEVNULL,
        text=True,
        check=False,
    )
    return pid if str(pid) in {line.strip() for line in result.stdout.splitlines()} else 0


UPGRADE_STATE_FILES = (
    ".maestro-server.pid",
    ".maestro-ollama.pid",
    ".maestro-stop-request",
    ".maestro-server.log",
    ".maestro-launch-status.txt",
    ".maestro-launch.log",
    ".maestro-launcher-wrapper.log",
    ".maestro-install-status.txt",
    ".maestro-install-summary.txt",
    ".maestro-install.log",
    ".maestro-installer-engine.log",
    ".maestro-setup.log",
)


def archive_previous_state(roots: list[Path]) -> None:
    stamp = time.strftime("%Y%m%d-%H%M%S")
    for root in roots:
        existing = [root / name for name in UPGRADE_STATE_FILES if (root / name).is_file()]
        if not existing:
            continue
        archive = root / ".maestro-previous-runs" / stamp
        archive.mkdir(parents=True, exist_ok=True)
        for path in existing:
            shutil.copy2(path, archive / path.name)
            path.unlink()
        append_log(f"UPGRADE archived {len(existing)} runtime traces under {archive}")


def stop_previous_install_processes(target: Path) -> list[Path]:
    if os.name != "nt":
        return []
    roots = install_roots(target)
    stopped = []
    for root in roots:
        request_installed_stop(root)
        for pid in previous_runtime_pids(root):
            if stop_pid(pid, f"runtime {root}"):
                stopped.append(root)
        pid_path = root / ".maestro-server.pid"
        try:
            pid = int(pid_path.read_text(encoding="utf-8").strip())
        except (FileNotFoundError, ValueError, OSError):
            pid = 0
        if pid and stop_pid(pid, f"server {root}"):
            stopped.append(root)
        ollama_pid = recorded_ollama_pid(root)
        if ollama_pid and stop_pid(ollama_pid, f"MAESTRO-owned Ollama {root}"):
            stopped.append(root)
    archive_previous_state(roots)
    append_log(
        "UPGRADE scan complete: "
        + (", ".join(str(root) for root in roots) if roots else "no prior install")
        + (f"; stopped {len(stopped)} process group(s)" if stopped else "; no running prior process")
    )
    return roots

def copy_payload(source: Path, target: Path) -> None:
    target.mkdir(parents=True, exist_ok=True)
    preserved = {
        target / ".env",
        target / ".maestro-model-ownership.json",
        target / "data" / "session-insights",
    }
    for path in source.rglob("*"):
        relative = path.relative_to(source)
        destination = target / relative
        if any(destination == keep or keep in destination.parents for keep in preserved):
            continue
        if path.is_dir():
            destination.mkdir(parents=True, exist_ok=True)
        else:
            destination.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(path, destination)


def sha256_file(path: Path) -> str:
    import hashlib

    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def verify_payload(root: Path, manifest: dict) -> None:
    failures = []
    for entry in manifest.get("files", []):
        path = root / entry["path"]
        if not path.is_file():
            failures.append(f"missing {entry['path']}")
            continue
        if path.stat().st_size != entry["bytes"] or sha256_file(path) != entry["sha256"]:
            failures.append(f"damaged {entry['path']}")
        if len(failures) >= 5:
            break
    if failures:
        raise RuntimeError("Installer payload verification failed: " + ", ".join(failures))


def load_install_engine(target: Path):
    path = target / "install.py"
    spec = importlib.util.spec_from_file_location("maestro_packaged_install", path)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"Cannot load {path}")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def run_engine(target: Path) -> int:
    target.mkdir(parents=True, exist_ok=True)
    log_path = target / ".maestro-installer-engine.log"
    with log_path.open("a", encoding="utf-8") as log:
        sys.stdout = log
        sys.stderr = log
        module = None
        try:
            prepend_runtime_paths(target)
            os.environ["MAESTRO_PACKAGED_INSTALL"] = "1"
            os.environ["MAESTRO_DEFER_LAUNCH"] = "1"
            os.chdir(target)
            module = load_install_engine(target)
            module.main()
            return 0
        except SystemExit as exc:
            return int(exc.code or 0)
        except BaseException as exc:
            traceback.print_exc(file=log)
            if module is not None:
                phase = next(
                    (
                        name
                        for name in reversed(module.PHASE_ORDER)
                        if module.PHASE_STATE.get(name, ("pending", ""))[0] == "in-progress"
                    ),
                    "install",
                )
                details = str(exc).strip() or "No error details were provided."
                message = f"{type(exc).__name__}: {details}"
                module.write_status(phase, "blocked", message)
                module.set_phase_state(phase, "blocked", message)
            return 1


def powershell_quote(value: Path | str) -> str:
    return str(value).replace("'", "''")


def create_shortcut(
    path: Path,
    target: Path,
    working_dir: Path,
    description: str,
    arguments: str = "",
) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    argument_text = arguments.replace("'", "''")
    script = (
        "$w=New-Object -ComObject WScript.Shell;"
        f"$s=$w.CreateShortcut('{powershell_quote(path)}');"
        f"$s.TargetPath='{powershell_quote(target)}';"
        f"$s.WorkingDirectory='{powershell_quote(working_dir)}';"
        f"$s.IconLocation='{powershell_quote(target)},0';"
        f"$s.Arguments='{argument_text}';"
        f"$s.Description='{description}';$s.Save()"
    )
    subprocess.run(
        ["powershell.exe", "-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", script],
        check=True,
        creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
    )


def shortcut_paths() -> list[Path]:
    desktop = Path(os.environ.get("USERPROFILE", str(Path.home()))) / "Desktop" / "MAESTRO.lnk"
    programs = Path(os.environ.get("APPDATA", "")) / "Microsoft" / "Windows" / "Start Menu" / "Programs" / "MAESTRO.lnk"
    return [desktop, programs]


def stop_shortcut_path() -> Path:
    return Path(os.environ.get("APPDATA", "")) / "Microsoft" / "Windows" / "Start Menu" / "Programs" / "Stop MAESTRO.lnk"


def register_uninstaller(target: Path, version: str) -> None:
    import winreg

    key_path = r"Software\Microsoft\Windows\CurrentVersion\Uninstall\Maestro"
    with winreg.CreateKey(winreg.HKEY_CURRENT_USER, key_path) as key:
        values = {
            "DisplayName": "MAESTRO",
            "DisplayVersion": version,
            "Publisher": PUBLISHER,
            "InstallLocation": str(target),
            "DisplayIcon": f"{target / 'Maestro.exe'},0",
            "UninstallString": f'"{target / "Maestro Setup.exe"}" --uninstall --target "{target}"',
        }
        for name, value in values.items():
            winreg.SetValueEx(key, name, 0, winreg.REG_SZ, value)
        winreg.SetValueEx(key, "NoModify", 0, winreg.REG_DWORD, 1)
        winreg.SetValueEx(key, "NoRepair", 0, winreg.REG_DWORD, 0)


def unregister_uninstaller() -> None:
    try:
        import winreg

        winreg.DeleteKey(
            winreg.HKEY_CURRENT_USER,
            r"Software\Microsoft\Windows\CurrentVersion\Uninstall\Maestro",
        )
    except OSError:
        pass


def uninstaller_is_registered() -> bool:
    try:
        import winreg

        with winreg.OpenKey(
            winreg.HKEY_CURRENT_USER,
            r"Software\Microsoft\Windows\CurrentVersion\Uninstall\Maestro",
        ):
            return True
    except OSError:
        return False


def finish_windows_install(target: Path, version: str) -> None:
    launcher = target / "Maestro.exe"
    for shortcut in shortcut_paths():
        create_shortcut(shortcut, launcher, target, "Launch MAESTRO")
    create_shortcut(
        stop_shortcut_path(),
        launcher,
        target,
        "Stop MAESTRO background processes",
        "--stop",
    )
    setup_copy = target / "Maestro Setup.exe"
    if Path(sys.executable).resolve() != setup_copy.resolve():
        shutil.copy2(sys.executable, setup_copy)
    register_uninstaller(target, version)


def validated_uninstall_target(target: Path) -> Path:
    expected = default_install_root().resolve()
    actual = Path(target).resolve()
    if actual != expected:
        raise RuntimeError(
            f"Refusing to remove unexpected path. Expected {expected}; received {actual}."
        )
    if actual.name.lower() != "maestro" or actual.parent.name.lower() != "programs":
        raise RuntimeError(f"Refusing unsafe MAESTRO uninstall target: {actual}")
    return actual


def configured_maestro_port(target: Path) -> int:
    port = 3001
    try:
        for line in (target / ".env").read_text(encoding="utf-8").splitlines():
            if line.strip().startswith("PORT="):
                port = int(line.split("=", 1)[1].strip())
    except (OSError, ValueError):
        pass
    return port if 1 <= port <= 65535 else 3001


def port_is_released(port: int) -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as probe:
        probe.settimeout(1)
        return probe.connect_ex(("127.0.0.1", port)) != 0


def ollama_api_ready() -> bool:
    try:
        with urllib.request.urlopen("http://127.0.0.1:11434/api/tags", timeout=2):
            return True
    except Exception:
        return False


def remove_selected_models(target: Path, records: list[dict[str, object]]) -> tuple[list[str], list[str]]:
    selected = [record for record in records if valid_model_name(str(record.get("name", "")))]
    if not selected:
        return [], []
    prepend_runtime_paths(target)
    executable = shutil.which("ollama") or shutil.which("ollama.exe")
    if not executable:
        raise RuntimeError("Ollama was not found. Reinstall or start Ollama, then run MAESTRO uninstall again.")

    temporary_server = None
    if not ollama_api_ready():
        temporary_server = subprocess.Popen(
            [executable, "serve"],
            cwd=str(target),
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        deadline = time.monotonic() + 20
        while time.monotonic() < deadline and not ollama_api_ready():
            if temporary_server.poll() is not None:
                break
            time.sleep(0.25)
        if not ollama_api_ready():
            if temporary_server.poll() is None:
                temporary_server.terminate()
            raise RuntimeError("Ollama could not start to remove MAESTRO's model. Start Ollama and retry uninstall.")

    removed: list[str] = []
    preserved: list[str] = []
    try:
        for record in selected:
            name = str(record["name"])
            expected_digest = str(record.get("digest", ""))
            current_digest = model_digest(name)
            if not expected_digest or not current_digest or current_digest != expected_digest:
                preserved.append(name)
                continue
            present = subprocess.run(
                [executable, "show", name],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                timeout=30,
                check=False,
            ).returncode == 0
            if not present:
                removed.append(name)
                continue
            result = subprocess.run(
                [executable, "rm", name],
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                text=True,
                timeout=180,
                check=False,
            )
            still_present = subprocess.run(
                [executable, "show", name],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                timeout=30,
                check=False,
            ).returncode == 0
            if result.returncode != 0 or still_present:
                details = (result.stdout or "").strip()
                raise RuntimeError(f"Could not remove Ollama model {name}. {details}".strip())
            removed.append(name)
    finally:
        if temporary_server is not None and temporary_server.poll() is None:
            temporary_server.terminate()
            try:
                temporary_server.wait(timeout=10)
            except subprocess.TimeoutExpired:
                temporary_server.kill()
                temporary_server.wait(timeout=5)
    return removed, preserved


def uninstall_cleanup_command(target: Path, parent_pid: int) -> str:
    target_value = powershell_quote(target)
    retry_message = powershell_quote(
        f"MAESTRO could not remove all application files from {target}. Restart Windows and run uninstall again."
    )
    return (
        f"$target='{target_value}'; $expected='{target_value}'; "
        f"Wait-Process -Id {int(parent_pid)} -ErrorAction SilentlyContinue; "
        "if ([IO.Path]::GetFullPath($target) -ne [IO.Path]::GetFullPath($expected)) { exit 3 }; "
        "for ($i=0; $i -lt 30 -and (Test-Path -LiteralPath $target); $i++) { "
        "Remove-Item -LiteralPath $target -Recurse -Force -ErrorAction SilentlyContinue; "
        "Start-Sleep -Milliseconds 500 }; "
        "if (Test-Path -LiteralPath $target) { "
        "Add-Type -AssemblyName PresentationFramework; "
        f"[System.Windows.MessageBox]::Show('{retry_message}','MAESTRO uninstall incomplete','OK','Error') | Out-Null; exit 1 }}; exit 0"
    )


def uninstall(target: Path, *, confirm: bool = True, remove_preexisting: bool | None = None) -> int:
    try:
        target = validated_uninstall_target(target)
    except RuntimeError as exc:
        if confirm:
            root = tk.Tk()
            root.withdraw()
            messagebox.showerror("MAESTRO", str(exc))
            root.destroy()
        return 2

    records = read_model_records(target)
    owned = [record for record in records if record.get("downloaded_by_maestro")]
    preexisting = [record for record in records if not record.get("downloaded_by_maestro")]
    root = tk.Tk() if confirm else None
    if root is not None:
        root.withdraw()
    owned_names = ", ".join(str(record["name"]) for record in owned)
    model_line = (
        f"The MAESTRO-downloaded local model ({owned_names}) will also be removed."
        if owned_names
        else "No model marked as downloaded by this MAESTRO installation was found."
    )
    if confirm and not messagebox.askyesno(
        "Uninstall MAESTRO",
        f"Remove MAESTRO from this computer?\n\n{model_line}\n\nOther Ollama models and the Ollama application will be kept.",
    ):
        if root is not None:
            root.destroy()
        return 0

    if preexisting and remove_preexisting is None and confirm:
        names = ", ".join(str(record["name"]) for record in preexisting)
        remove_preexisting = messagebox.askyesno(
            "Keep pre-existing model?",
            f"MAESTRO found {names} already installed before it managed the model.\n\n"
            "Remove this exact model too? Choose No to preserve it.",
        )
    selected_records = [*owned, *(preexisting if remove_preexisting else [])]
    stop_previous_install_processes(target)
    deadline = time.monotonic() + 10
    remaining = previous_runtime_pids(target)
    while remaining and time.monotonic() < deadline:
        time.sleep(0.25)
        remaining = previous_runtime_pids(target)
    if remaining:
        if confirm:
            messagebox.showerror(
                "MAESTRO",
                "MAESTRO could not close all of its background processes.\n\n"
                "Use Windows Start > Stop MAESTRO, then run uninstall again.",
            )
        if root is not None:
            root.destroy()
        return 1
    port = configured_maestro_port(target)
    if not port_is_released(port):
        if confirm:
            messagebox.showerror(
                "MAESTRO",
                f"MAESTRO's port {port} is still in use. Use Windows Start > Stop MAESTRO, then run uninstall again.",
            )
        if root is not None:
            root.destroy()
        return 1
    try:
        removed_models, preserved_models = remove_selected_models(target, selected_records)
    except (OSError, subprocess.SubprocessError, RuntimeError) as exc:
        if confirm:
            messagebox.showerror(
                "MAESTRO uninstall incomplete",
                f"Application files were kept so you can retry safely.\n\n{exc}",
            )
        if root is not None:
            root.destroy()
        return 1
    preserved_models.extend(
        str(record["name"]) for record in preexisting if not remove_preexisting
    )
    shortcuts = [*shortcut_paths(), stop_shortcut_path()]
    try:
        for shortcut in shortcuts:
            shortcut.unlink(missing_ok=True)
    except OSError as exc:
        if confirm:
            messagebox.showerror(
                "MAESTRO uninstall incomplete",
                f"The local model step finished, but a shortcut could not be removed. Retry uninstall.\n\n{exc}",
            )
        if root is not None:
            root.destroy()
        return 1
    unregister_uninstaller()
    remaining_shortcuts = [str(shortcut) for shortcut in shortcuts if shortcut.exists()]
    if remaining_shortcuts or uninstaller_is_registered():
        details = ", ".join(remaining_shortcuts) or "Windows uninstall registration"
        if confirm:
            messagebox.showerror(
                "MAESTRO uninstall incomplete",
                f"Could not remove: {details}. Run MAESTRO uninstall again.",
            )
        if root is not None:
            root.destroy()
        return 1
    command = uninstall_cleanup_command(target, os.getpid())
    subprocess.Popen(
        ["powershell.exe", "-NoProfile", "-WindowStyle", "Hidden", "-Command", command],
        creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
    )
    if confirm:
        messagebox.showinfo(
            "MAESTRO",
            "MAESTRO is stopped. Its shortcuts and registration are removed, and its application files will be deleted when this window closes.\n\n"
            + (f"Removed local model: {', '.join(removed_models)}.\n" if removed_models else "")
            + (f"Preserved changed or pre-existing model: {', '.join(preserved_models)}.\n" if preserved_models else "")
            + "If file cleanup cannot finish, MAESTRO will show a retry message.",
        )
    if root is not None:
        root.destroy()
    return 0


def read_status_file(path: Path) -> dict[str, str]:
    values: dict[str, str] = {}
    if not path.is_file():
        return values
    for line in path.read_text(encoding="utf-8", errors="replace").splitlines():
        if "=" in line:
            key, value = line.split("=", 1)
            values[key] = value
    return values


def self_test(report: Path) -> int:
    progress = report.with_name(f"{report.stem}-progress.txt")

    def record_stage(stage: str) -> None:
        progress.write_text(f"{stage}\n", encoding="utf-8")

    record_stage("payload-integrity")
    manifest = load_payload_manifest()
    required = [
        "server.js",
        "install.py",
        "maestro_model_ownership.py",
        "start.py",
        "Maestro.exe",
        "runtime/node/node.exe",
        "student-engine/run.js",
        "student-engine/report.js",
    ]
    missing = [name for name in required if not (payload_root() / name).exists()]
    expected = manifest.get("architecture")
    actual = host_architecture()
    integrity_error = ""
    engine_import_error = ""
    launcher_import_error = ""
    installed_launch_error = ""
    installed_launch_state = ""
    installed_stop_error = ""
    installed_stop_state = ""
    installed_files = 0
    try:
        verify_payload(payload_root(), manifest)
    except Exception as exc:
        integrity_error = str(exc)
    record_stage("install-engine-import")
    try:
        os.environ["MAESTRO_PACKAGED_INSTALL"] = "1"
        engine = load_install_engine(payload_root())
        if not callable(getattr(engine, "main", None)):
            raise RuntimeError("install.py does not expose main()")
    except Exception as exc:
        engine_import_error = f"{type(exc).__name__}: {exc}"
    launcher_report = report.with_name(f"{report.stem}-launcher.json")
    record_stage("launcher-import")
    try:
        completed = subprocess.run(
            [str(payload_root() / "Maestro.exe"), "--self-test", str(launcher_report)],
            env=frozen_child_environment(),
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            timeout=60,
            check=False,
        )
        if completed.returncode != 0:
            raise RuntimeError(f"Maestro.exe self-test exited with code {completed.returncode}")
        if not launcher_report.is_file():
            raise RuntimeError("Maestro.exe did not write its self-test report")
        launcher_result = json.loads(launcher_report.read_text(encoding="utf-8"))
        if not launcher_result.get("ok"):
            raise RuntimeError(launcher_result.get("engine_import_error") or "launcher engine import failed")
    except Exception as exc:
        launcher_import_error = f"{type(exc).__name__}: {exc}"
    finally:
        launcher_report.unlink(missing_ok=True)

    launch_reached_running = False
    record_stage("installed-payload-copy")
    try:
        with tempfile.TemporaryDirectory(
            prefix="maestro-installed-launch-",
            ignore_cleanup_errors=True,
        ) as temp_value:
            installed_root = Path(temp_value) / "Maestro"
            copy_payload(payload_root(), installed_root)
            verify_payload(installed_root, manifest)
            installed_files = sum(
                1 for entry in manifest.get("files", [])
                if (installed_root / entry["path"]).is_file()
            )
            with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as reservation:
                reservation.bind(("127.0.0.1", 0))
                port = reservation.getsockname()[1]
            launch_environment = frozen_child_environment()
            launch_environment.update({
                "MAESTRO_LAUNCH_SELF_TEST": "1",
                "MAESTRO_SUPPRESS_BROWSER": "1",
                "PORT": str(port),
            })
            launch_process = subprocess.Popen(
                [str(installed_root / "Maestro.exe")],
                cwd=str(installed_root),
                env=launch_environment,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
            try:
                record_stage("installed-launch")
                deadline = time.monotonic() + 120
                status: dict[str, str] = {}
                while time.monotonic() < deadline:
                    status = read_status_file(installed_root / ".maestro-launch-status.txt")
                    installed_launch_state = status.get("state", "")
                    if installed_launch_state == "running":
                        launch_reached_running = True
                        break
                    if installed_launch_state == "blocked":
                        raise RuntimeError(status.get("details") or "installed launch was blocked")
                    result = launch_process.poll()
                    if result is not None:
                        raise RuntimeError(f"installed Maestro.exe exited with code {result}")
                    time.sleep(0.25)
                else:
                    raise RuntimeError("installed launcher did not reach running state within 120 seconds")

                stop_environment = dict(launch_environment)
                stop_environment["MAESTRO_SUPPRESS_STOP_CONFIRMATION"] = "1"
                record_stage("installed-stop")
                stopped = subprocess.run(
                    [str(installed_root / "Maestro.exe"), "--stop"],
                    cwd=str(installed_root),
                    env=stop_environment,
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.DEVNULL,
                    timeout=45,
                    check=False,
                )
                stop_status = read_status_file(installed_root / ".maestro-launch-status.txt")
                installed_stop_state = stop_status.get("state", "")
                if stopped.returncode != 0:
                    raise RuntimeError(
                        f"Stop MAESTRO exited with code {stopped.returncode}: "
                        + (stop_status.get("details") or "no shutdown details")
                    )
                if installed_stop_state != "stopped":
                    raise RuntimeError(
                        "Stop MAESTRO never reached stopped state: "
                        + (stop_status.get("details") or installed_stop_state or "no status")
                    )
                launch_process.wait(timeout=30)
                if (installed_root / ".maestro-server.pid").exists():
                    raise RuntimeError("Stop MAESTRO left a server PID file behind")
                with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as probe:
                    probe.settimeout(1)
                    if probe.connect_ex(("127.0.0.1", port)) == 0:
                        raise RuntimeError(f"Stop MAESTRO left port {port} open")
            finally:
                if launch_process.poll() is None:
                    subprocess.run(
                        ["taskkill", "/PID", str(launch_process.pid), "/T", "/F"],
                        creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
                        stdout=subprocess.DEVNULL,
                        stderr=subprocess.DEVNULL,
                        check=False,
                    )
            record_stage("installed-cleanup")
    except Exception as exc:
        if launch_reached_running:
            installed_stop_error = f"{type(exc).__name__}: {exc}"
        else:
            installed_launch_error = f"{type(exc).__name__}: {exc}"

    record_stage("write-report")
    result = {
        "ok": (
            not missing
            and expected == actual
            and not integrity_error
            and not engine_import_error
            and not launcher_import_error
            and not installed_launch_error
            and not installed_stop_error
            and manifest.get("cartridge_count", 0) > 0
        ),
        "version": manifest.get("maestro_version"),
        "install_scope": INSTALL_SCOPE,
        "expected_architecture": expected,
        "actual_architecture": actual,
        "payload_files": len(manifest.get("files", [])),
        "installed_files": installed_files,
        "cartridge_count": manifest.get("cartridge_count"),
        "missing": missing,
        "integrity_error": integrity_error,
        "engine_import_error": engine_import_error,
        "launcher_import_error": launcher_import_error,
        "installed_launch_state": installed_launch_state,
        "installed_launch_error": installed_launch_error,
        "installed_stop_state": installed_stop_state,
        "installed_stop_error": installed_stop_error,
    }
    report.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    record_stage("complete")
    return 0 if result["ok"] else 1


class InstallerUI:
    def __init__(self) -> None:
        self.manifest = load_payload_manifest()
        self.version = self.manifest["maestro_version"]
        self.target = default_install_root()
        self.engine: subprocess.Popen | None = None
        self.launch_process: subprocess.Popen | None = None
        self.launch_started = 0.0
        self.installing = False
        self.last_phase = ""
        self.prepare_thread: threading.Thread | None = None
        self.prepare_error = ""

        self.root = tk.Tk()
        self.root.title(f"MAESTRO {self.version} Setup")
        self.root.geometry("900x640")
        self.root.resizable(False, False)
        self.root.configure(bg=PAPER)
        try:
            self.root.iconbitmap(str(asset_path("maestro.ico")))
        except Exception:
            pass
        self.root.protocol("WM_DELETE_WINDOW", self.on_close)
        self.logo = tk.PhotoImage(file=str(asset_path("maestro-mark.png"))).subsample(16, 16)
        self.guide_logo = tk.PhotoImage(file=str(asset_path("maestro-mark.png"))).subsample(20, 20)
        self.stage_rows: list[tuple[tk.Label, tk.Label]] = []
        self._build()

    def _build(self) -> None:
        header = tk.Frame(self.root, bg=WHITE, height=88, padx=28, pady=16, highlightthickness=1, highlightbackground=LINE)
        header.pack(fill="x")
        header.pack_propagate(False)
        tk.Label(header, image=self.logo, bg=WHITE).pack(side="left")
        brand = tk.Frame(header, bg=WHITE)
        brand.pack(side="left", padx=(14, 0))
        tk.Label(brand, text="MAESTRO", bg=WHITE, fg=INK, anchor="w", font=("Segoe UI", 18, "bold")).pack(fill="x")
        tk.Label(
            brand,
            text="LOCAL SOCRATIC MATHEMATICS TUTOR",
            bg=WHITE,
            fg=MUTED,
            anchor="w",
            font=("Segoe UI", 8, "bold"),
        ).pack(fill="x", pady=(2, 0))
        tk.Label(
            header,
            text=f"VERSION {self.version}  ·  WINDOWS {self.manifest['architecture'].upper()}",
            bg=WHITE,
            fg=MUTED,
            font=("Segoe UI", 8, "bold"),
        ).pack(side="right")

        body = tk.Frame(self.root, bg=PAPER)
        body.pack(fill="both", expand=True)

        rail = tk.Frame(body, width=220, bg=SOFT, padx=24, pady=28)
        rail.pack(side="left", fill="y")
        rail.pack_propagate(False)
        tk.Label(
            rail,
            text="INSTALLATION",
            bg=SOFT,
            fg=MUTED,
            anchor="w",
            font=("Segoe UI", 8, "bold"),
        ).pack(fill="x", pady=(0, 18))
        for index, label in enumerate(STAGE_LABELS):
            row = tk.Frame(rail, bg=SOFT)
            row.pack(fill="x", pady=5)
            marker = tk.Label(
                row,
                text=f"{index + 1:02d}",
                width=3,
                bg=SOFT,
                fg=MUTED,
                anchor="w",
                font=("Segoe UI", 8, "bold"),
            )
            marker.pack(side="left")
            name = tk.Label(row, text=label, bg=SOFT, fg=MUTED, anchor="w", font=("Segoe UI", 9))
            name.pack(side="left", padx=(8, 0))
            self.stage_rows.append((marker, name))
        tk.Label(
            rail,
            text="LOCAL BY DEFAULT\nNO ADMINISTRATOR REQUIRED",
            justify="left",
            bg=SOFT,
            fg=MUTED,
            anchor="sw",
            font=("Segoe UI", 7, "bold"),
        ).pack(side="bottom", fill="x", pady=(0, 8))
        tk.Label(
            rail,
            text=COPYRIGHT,
            justify="left",
            bg=SOFT,
            fg=MUTED,
            anchor="sw",
            font=("Segoe UI", 7),
        ).pack(side="bottom", fill="x")

        right = tk.Frame(body, bg=PAPER, padx=42, pady=28)
        right.pack(side="left", fill="both", expand=True)
        self.title = tk.Label(right, text="Ready when you are", bg=PAPER, fg=INK, anchor="w", font=("Segoe UI", 25, "bold"))
        self.title.pack(fill="x")
        self.subtitle = tk.Label(
            right,
            text="PRIVATE WINDOWS SETUP",
            bg=PAPER,
            fg=FOREST,
            anchor="w",
            font=("Segoe UI", 8, "bold"),
        )
        self.subtitle.pack(fill="x", pady=(6, 22))
        self.status = tk.Label(
            right,
            text=f"Install MAESTRO, its local AI engine, and all {self.manifest['cartridge_count']} learning cartridges.",
            bg=PAPER,
            fg=INK,
            justify="left",
            anchor="nw",
            wraplength=540,
            font=("Segoe UI", 12),
        )
        self.status.pack(fill="x")
        self.detail = tk.Label(
            right,
            text="For this Windows account only. Internet and approximately 12 GB of free space are required; no administrator password is needed.",
            bg=PAPER,
            fg=MUTED,
            justify="left",
            anchor="nw",
            wraplength=540,
            font=("Segoe UI", 9),
        )
        self.detail.pack(fill="x", pady=(9, 18))

        story = tk.Frame(right, bg=WHITE, padx=18, pady=15, highlightthickness=1, highlightbackground=LINE)
        story.pack(fill="x", pady=(0, 17))
        self.story_title = tk.Label(
            story,
            text=PHASE_STORIES["install"][0],
            bg=WHITE,
            fg=FOREST,
            anchor="w",
            font=("Segoe UI", 11, "bold"),
        )
        self.story_title.pack(fill="x")
        self.story_copy = tk.Label(
            story,
            text=PHASE_STORIES["install"][1],
            bg=WHITE,
            fg=INK,
            justify="left",
            anchor="w",
            wraplength=505,
            font=("Segoe UI", 9),
        )
        self.story_copy.pack(fill="x", pady=(5, 0))
        self.faq_button = tk.Button(
            story,
            text="Explore the MAESTRO product guide  →",
            command=self.show_faq,
            bg=WHITE,
            fg=FOREST,
            activebackground=WHITE,
            activeforeground=FOREST_DARK,
            relief="flat",
            anchor="w",
            padx=0,
            pady=3,
            font=("Segoe UI", 9, "bold"),
            cursor="hand2",
        )
        self.faq_button.pack(fill="x", pady=(9, 0))

        style = ttk.Style(self.root)
        style.theme_use("clam")
        style.configure("Maestro.Horizontal.TProgressbar", troughcolor=SOFT, background=FOREST, borderwidth=0, thickness=8)
        self.progress = ttk.Progressbar(right, style="Maestro.Horizontal.TProgressbar", maximum=100, mode="determinate")
        self.progress.pack(fill="x", pady=(2, 7))
        self.percent = tk.Label(right, text="", bg=PAPER, fg=MUTED, anchor="e", font=("Segoe UI", 9, "bold"))
        self.percent.pack(fill="x")

        tk.Frame(right, bg=LINE, height=1).pack(fill="x", pady=(18, 13))
        self.path_label = tk.Label(right, text=f"INSTALL LOCATION\n{self.target}", bg=PAPER, fg=MUTED, justify="left", anchor="w", font=("Segoe UI", 8))
        self.path_label.pack(fill="x")
        buttons = tk.Frame(right, bg=PAPER)
        buttons.pack(side="bottom", fill="x")
        self.cancel_button = tk.Button(
            buttons,
            text="Cancel",
            command=self.on_close,
            bg=SOFT,
            fg=INK,
            activebackground=LINE,
            relief="flat",
            padx=22,
            pady=9,
            font=("Segoe UI", 10),
        )
        self.cancel_button.pack(side="right")
        self.install_button = tk.Button(
            buttons,
            text="Begin local setup",
            command=self.start_install,
            bg=FOREST,
            fg="white",
            activebackground=FOREST_DARK,
            activeforeground="white",
            relief="flat",
            padx=26,
            pady=9,
            font=("Segoe UI", 10, "bold"),
        )
        self.install_button.pack(side="right", padx=(0, 10))
        self.update_stage_rail("install")

    def show_faq(self) -> None:
        dialog = tk.Toplevel(self.root)
        dialog.title("MAESTRO · Product guide")
        dialog.geometry("900x640")
        dialog.minsize(820, 580)
        dialog.configure(bg=PAPER)
        dialog.transient(self.root)
        try:
            dialog.iconbitmap(str(asset_path("maestro.ico")))
        except Exception:
            pass

        nav = tk.Frame(dialog, width=250, bg=FOREST, padx=22, pady=24)
        nav.pack(side="left", fill="y")
        nav.pack_propagate(False)
        tk.Label(nav, image=self.guide_logo, bg=FOREST).pack(anchor="w")
        tk.Label(
            nav,
            text="MAESTRO",
            bg=FOREST,
            fg=PAPER,
            anchor="w",
            font=("Segoe UI", 16, "bold"),
        ).pack(fill="x", pady=(12, 0))
        tk.Label(
            nav,
            text="LOCAL PRODUCT GUIDE",
            bg=FOREST,
            fg="#CDE0DA",
            anchor="w",
            font=("Segoe UI", 8, "bold"),
        ).pack(fill="x", pady=(2, 20))

        content = tk.Frame(dialog, bg=PAPER, padx=38, pady=34)
        content.pack(side="left", fill="both", expand=True)
        guide_kicker = tk.Label(content, text="", bg=PAPER, fg=FOREST, anchor="w", font=("Segoe UI", 8, "bold"))
        guide_kicker.pack(fill="x")
        guide_title = tk.Label(
            content,
            text="",
            bg=PAPER,
            fg=INK,
            justify="left",
            anchor="nw",
            wraplength=545,
            font=("Segoe UI", 23, "bold"),
        )
        guide_title.pack(fill="x", pady=(8, 18))
        guide_body = tk.Label(
            content,
            text="",
            bg=PAPER,
            fg=INK,
            justify="left",
            anchor="nw",
            wraplength=545,
            font=("Segoe UI", 11),
        )
        guide_body.pack(fill="x")

        nav_buttons: list[tk.Button] = []

        def select_section(index: int) -> None:
            label, title, body = FAQ_SECTIONS[index]
            guide_kicker.configure(text=label.upper())
            guide_title.configure(text=title)
            guide_body.configure(text=body.format(cartridge_count=self.manifest["cartridge_count"]))
            for button_index, button in enumerate(nav_buttons):
                selected = button_index == index
                button.configure(
                    bg="#F2EEE5" if selected else FOREST,
                    fg=FOREST if selected else "#E6F0ED",
                    activebackground="#F2EEE5" if selected else FOREST_DARK,
                    activeforeground=FOREST if selected else WHITE,
                )

        for index, (label, _, _) in enumerate(FAQ_SECTIONS):
            button = tk.Button(
                nav,
                text=label,
                command=lambda section_index=index: select_section(section_index),
                bg=FOREST,
                fg="#E6F0ED",
                activebackground=FOREST_DARK,
                activeforeground=WHITE,
                relief="flat",
                anchor="w",
                padx=10,
                pady=6,
                font=("Segoe UI", 9),
                cursor="hand2",
            )
            button.pack(fill="x", pady=1)
            nav_buttons.append(button)
        tk.Label(
            nav,
            text=COPYRIGHT,
            bg=FOREST,
            fg="#B9D0C9",
            anchor="w",
            font=("Segoe UI", 7),
        ).pack(side="bottom", fill="x")

        actions = tk.Frame(content, bg=PAPER)
        actions.pack(side="bottom", fill="x")
        tk.Button(
            actions,
            text="Québec resources",
            command=lambda: webbrowser.open(
                "https://www.quebec.ca/en/education/preschool-elementary-and-secondary-schools/"
                "programs-training-evaluation/quebec-education-program/secondary/mathematics"
            ),
            bg=SOFT,
            fg=FOREST,
            relief="flat",
            padx=14,
            pady=8,
            cursor="hand2",
        ).pack(side="left")
        tk.Button(
            actions,
            text="Installation guide",
            command=lambda: webbrowser.open(
                "docs/user/installation.md"
            ),
            bg=SOFT,
            fg=FOREST,
            relief="flat",
            padx=14,
            pady=8,
            cursor="hand2",
        ).pack(side="left", padx=(8, 0))
        tk.Button(
            actions,
            text="Close",
            command=dialog.destroy,
            bg=FOREST,
            fg="white",
            activebackground=FOREST_DARK,
            activeforeground=WHITE,
            relief="flat",
            padx=18,
            pady=8,
        ).pack(side="right")
        select_section(0)

    def update_stage_rail(self, phase: str) -> None:
        active_index = STAGE_PHASE_INDEX.get(phase, 0)
        for index, (marker, label) in enumerate(self.stage_rows):
            complete = index < active_index
            active = index == active_index
            marker.configure(
                text="✓" if complete else f"{index + 1:02d}",
                fg=FOREST if complete or active else MUTED,
                font=("Segoe UI", 8, "bold"),
            )
            label.configure(
                fg=INK if active else (FOREST if complete else MUTED),
                font=("Segoe UI", 9, "bold" if active else "normal"),
            )

    def update_story(self, phase: str) -> None:
        title, copy = PHASE_STORIES.get(phase, PHASE_STORIES["install"])
        self.story_title.configure(text=title)
        self.story_copy.configure(text=copy)
        self.update_stage_rail(phase)

    def show_faq(self) -> None:
        dialog = tk.Toplevel(self.root)
        dialog.title("MAESTRO · Local prototype FAQ")
        dialog.geometry("720x560")
        dialog.minsize(620, 460)
        dialog.configure(bg=PAPER)
        dialog.transient(self.root)
        try:
            dialog.iconbitmap(str(asset_path("maestro.ico")))
        except Exception:
            pass

        header = tk.Frame(dialog, bg=TEAL, padx=26, pady=20)
        header.pack(fill="x")
        tk.Label(
            header,
            text="Benvenuto. Your classroom is staying local.",
            bg=TEAL,
            fg=PAPER,
            anchor="w",
            font=("Segoe UI", 17, "bold"),
        ).pack(fill="x")
        tk.Label(
            header,
            text="A plain-language guide to the model, privacy, evidence, and Tutor View.",
            bg=TEAL,
            fg="#DDEBE7",
            anchor="w",
            font=("Segoe UI", 9),
        ).pack(fill="x", pady=(5, 0))

        content = tk.Frame(dialog, bg=PAPER, padx=24, pady=18)
        content.pack(fill="both", expand=True)
        text_widget = tk.Text(
            content,
            wrap="word",
            bg=PAPER,
            fg=INK,
            relief="flat",
            padx=4,
            pady=4,
            font=("Segoe UI", 10),
            spacing1=2,
            spacing3=7,
        )
        scrollbar = ttk.Scrollbar(content, orient="vertical", command=text_widget.yview)
        text_widget.configure(yscrollcommand=scrollbar.set)
        text_widget.pack(side="left", fill="both", expand=True)
        scrollbar.pack(side="right", fill="y")
        text_widget.insert(
            "1.0",
            INSTALL_FAQ_TEMPLATE.format(cartridge_count=self.manifest["cartridge_count"]),
        )
        text_widget.configure(state="disabled")

        actions = tk.Frame(dialog, bg=PAPER, padx=24, pady=16)
        actions.pack(fill="x")
        tk.Button(
            actions,
            text="Québec mathematics resources",
            command=lambda: webbrowser.open(
                "https://www.quebec.ca/en/education/preschool-elementary-and-secondary-schools/"
                "programs-training-evaluation/quebec-education-program/secondary/mathematics"
            ),
            bg="#EEF1ED",
            fg=TEAL,
            relief="flat",
            padx=14,
            pady=8,
            cursor="hand2",
        ).pack(side="left")
        tk.Button(
            actions,
            text="Installation guide",
            command=lambda: webbrowser.open(
                "https://github.com/ElefanteAI/Maistro/blob/main/docs/user/installation.md"
            ),
            bg="#EEF1ED",
            fg=TEAL,
            relief="flat",
            padx=14,
            pady=8,
            cursor="hand2",
        ).pack(side="left", padx=(8, 0))
        tk.Button(
            actions,
            text="Close",
            command=dialog.destroy,
            bg=TERRACOTTA,
            fg="white",
            relief="flat",
            padx=18,
            pady=8,
        ).pack(side="right")

    def update_story(self, phase: str) -> None:
        title, copy = PHASE_STORIES.get(phase, PHASE_STORIES["install"])
        self.story_title.configure(text=title)
        self.story_copy.configure(text=copy)

    def start_install(self) -> None:
        if self.installing:
            return
        self.installing = True
        self.install_button.configure(state="disabled")
        self.title.configure(text="Installing MAESTRO")
        self.status.configure(text="Preparing application files...")
        self.progress["value"] = 2
        self.percent.configure(text="2%")
        self.engine = None
        self.prepare_error = ""
        self.prepare_thread = threading.Thread(target=self._prepare_and_start, daemon=True)
        self.prepare_thread.start()
        self.root.after(250, self.poll_prepare)

    def _prepare_and_start(self) -> None:
        try:
            append_log("PREPARE started")
            self.target.mkdir(parents=True, exist_ok=True)
            stop_previous_install_processes(self.target)
            verify_payload(payload_root(), self.manifest)
            copy_payload(payload_root(), self.target)
            verify_payload(self.target, self.manifest)
            command = [sys.executable, "--engine", "--target", str(self.target)]
            self.engine = subprocess.Popen(
                command,
                creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
            )
            append_log(f"PREPARE engine started pid={self.engine.pid}")
        except Exception as exc:
            self.prepare_error = f"{type(exc).__name__}: {exc}"
            append_log(f"PREPARE failed: {self.prepare_error}")

    def poll_prepare(self) -> None:
        if self.prepare_error:
            self.fail(self.prepare_error)
            return
        if self.engine is not None:
            self.poll()
            return
        if self.prepare_thread is not None and self.prepare_thread.is_alive():
            self.root.after(250, self.poll_prepare)
            return
        self.fail("The installer preparation worker stopped before the installation engine started.")

    def parse_status(self) -> tuple[str, str, str]:
        path = self.target / ".maestro-install-status.txt"
        if not path.exists():
            return "install", "in-progress", "Preparing files"
        values = {}
        for line in path.read_text(encoding="utf-8", errors="replace").splitlines():
            if "=" in line:
                key, value = line.split("=", 1)
                values[key] = value
        return values.get("phase", "install"), values.get("state", "in-progress"), values.get("details", "")

    def poll(self) -> None:
        if self.engine is None:
            return
        phase, state, details = self.parse_status()
        base = PHASE_PROGRESS.get(phase, PHASE_PROGRESS.get(self.last_phase, 4))
        match = re.search(r"(\d{1,3})%", details)
        if match:
            phase_percent = min(100, int(match.group(1)))
            end = PHASE_END_PROGRESS.get(phase, base)
            value = min(99, base + int((end - base) * phase_percent / 100))
        else:
            value = base
        if phase != self.last_phase:
            self.last_phase = phase
            if phase == "AI model" and state != "done":
                self.progress.configure(mode="indeterminate")
                self.progress.start(12)
            else:
                self.progress.stop()
                self.progress.configure(mode="determinate")
        self.status.configure(text=self.phase_text(phase, state))
        self.update_story(phase)
        self.detail.configure(text=details or "Please keep this window open.")
        if str(self.progress["mode"]) == "determinate":
            self.progress["value"] = value
            self.percent.configure(text=f"{value}%")
        else:
            self.percent.configure(text="Downloading model...")

        result = self.engine.poll()
        if result is None:
            self.root.after(500, self.poll)
            return
        self.progress.stop()
        self.progress.configure(mode="determinate")
        if result == 0:
            try:
                finish_windows_install(self.target, self.version)
                self.complete()
            except Exception as exc:
                self.fail(str(exc))
        else:
            self.fail(details if state == "blocked" and details else "The installer engine reported a failure.")

    @staticmethod
    def phase_text(phase: str, state: str) -> str:
        labels = {
            "install": "Preparing MAESTRO...",
            "Provider selection": "Configuring private local tutoring...",
            "Node.js": "Verifying the application runtime...",
            "Project dependencies": "Installing MAESTRO logic and cartridges...",
            "Ollama": "Installing the local AI service...",
            "AI model": "Downloading Gemma 4 E2B IT QAT...",
            "Configuration": "Writing local configuration...",
            "Launch": "Finishing installation...",
        }
        suffix = " Complete." if state == "done" else ""
        return labels.get(phase, f"{phase}...") + suffix

    def complete(self) -> None:
        self.progress["value"] = 100
        self.percent.configure(text="100%")
        self.title.configure(text="Starting MAESTRO")
        self.update_story("Launch")
        self.status.configure(text="Installation completed. Starting the local server...")
        self.detail.configure(text="Your browser will open automatically when MAESTRO is ready.")
        self.install_button.configure(text="Starting...", state="disabled")
        self.cancel_button.configure(text="Close")
        self.launch()

    def launch(self) -> None:
        if self.launch_process is not None and self.launch_process.poll() is None:
            return
        try:
            self.launch_started = time.time()
            self.launch_process = subprocess.Popen(
                [str(self.target / "Maestro.exe")],
                cwd=self.target,
                env=frozen_child_environment(),
                creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
            )
            self.root.after(250, self.poll_launch)
        except Exception as exc:
            self.fail(f"MAESTRO was installed but could not be launched: {exc}")

    def poll_launch(self) -> None:
        status_path = self.target / ".maestro-launch-status.txt"
        status = {}
        try:
            if status_path.is_file() and status_path.stat().st_mtime >= self.launch_started:
                status = read_status_file(status_path)
        except OSError:
            status = {}
        state = status.get("state", "")
        if state == "running":
            self._launch_succeeded(status.get("details", "MAESTRO is ready."))
            return
        if state == "blocked":
            details = status.get("details", "No launch details were provided.")
            self.fail(f"MAESTRO was installed but did not start: {details}")
            return
        if self.launch_process is not None:
            result = self.launch_process.poll()
            if result is not None:
                self.fail(
                    f"MAESTRO was installed but its launcher exited with code {result}. "
                    f"See {self.target / '.maestro-launch.log'}"
                )
                return
        if time.time() - self.launch_started >= 120:
            self.fail(
                f"MAESTRO was installed but did not become ready. "
                f"See {self.target / '.maestro-launch.log'}"
            )
            return
        self.root.after(500, self.poll_launch)

    def _launch_succeeded(self, url: str) -> None:
        self.installing = False
        self.title.configure(text="MAESTRO is open")
        self.status.configure(text="The local server is running and your browser has opened.")
        self.detail.configure(text=url)
        self.install_button.configure(text="Running", state="disabled")
        self.root.after(1800, self.root.destroy)

    def _launch_succeeded(self, url: str) -> None:
        self.installing = False
        self.title.configure(text="MAESTRO is open")
        self.status.configure(text="The local server is running and your browser has opened.")
        self.detail.configure(text=url)
        self.install_button.configure(text="Running", state="disabled")
        self.root.after(1800, self.root.destroy)

    def fail(self, message: str) -> None:
        append_log(f"UI failure: {message}")
        self.progress.stop()
        self.progress.configure(mode="determinate")
        self.title.configure(text="Installation needs attention")
        self.story_title.configure(text="Nothing is hidden.")
        self.story_copy.configure(
            text="The local files and logs are still here. Retry the repair, or use the FAQ and logs to see exactly what needs attention."
        )
        self.status.configure(text=message)
        self.detail.configure(text=f"Rerun this setup to repair the installation. Logs are in {self.target}.")
        self.install_button.configure(text="Retry", state="normal", command=self.start_install)
        self.cancel_button.configure(text="Close")
        self.installing = False

    def on_close(self) -> None:
        if self.engine and self.engine.poll() is None:
            if not messagebox.askyesno("Cancel installation?", "Stop now? You can rerun setup to continue the installation."):
                return
            subprocess.run(
                ["taskkill", "/PID", str(self.engine.pid), "/T", "/F"],
                creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                check=False,
            )
        self.root.destroy()

    def run(self) -> int:
        self.root.mainloop()
        return 0


def argument_value(name: str) -> str | None:
    try:
        index = sys.argv.index(name)
    except ValueError:
        return None
    return sys.argv[index + 1] if index + 1 < len(sys.argv) else None


def main() -> int:
    target_value = argument_value("--target")
    target = Path(target_value).resolve() if target_value else default_install_root()
    if "--engine" in sys.argv:
        return run_engine(target)
    if "--uninstall" in sys.argv:
        return uninstall(
            target,
            confirm="--yes" not in sys.argv,
            remove_preexisting=True if "--remove-preexisting-model" in sys.argv else None,
        )
    report_value = argument_value("--self-test")
    if report_value:
        return self_test(Path(report_value).resolve())
    expected = load_payload_manifest().get("architecture")
    actual = host_architecture()
    if expected != actual:
        root = tk.Tk()
        root.withdraw()
        messagebox.showerror(
            "Wrong MAESTRO installer",
            f"This setup is for Windows {str(expected).upper()}, but this computer is {actual.upper()}.\n\nDownload the {actual.upper()} setup instead.",
        )
        root.destroy()
        return 2
    return InstallerUI().run()


if __name__ == "__main__":
    raise SystemExit(main())
