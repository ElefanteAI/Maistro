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
import webbrowser
from pathlib import Path

import tkinter as tk
from tkinter import messagebox, ttk


PRODUCT = "MAESTRO"
PUBLISHER = "ElefanteAI"
INSTALL_SCOPE = "current-user"
INK = "#1A201A"
MUTED = "#5C665C"
TEAL = "#146B62"
TERRACOTTA = "#C4623A"
GOLD = "#C79A2B"
PAPER = "#FFFDF8"
SOFT = "#E8EEEA"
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

PHASE_STORIES = {
    "install": (
        "Making room for a fresh classroom.",
        "MAESTRO checks for an earlier install, closes only its own processes, and preserves your settings.",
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

WHAT IF THIS COMPUTER HAD AN OLDER MAESTRO?
The setup checks the current-user uninstall record and the previous install folder, stops only MAESTRO launcher/server processes that belong to those folders, then repairs the installation in place. Your .env and optional counter-only session summaries are preserved.

WHAT IF THE SESSION LOOKS LIKE A PHANTOM?
If a previous build left an empty resumable session, MAESTRO quietly rotates to a fresh session and purges only that empty snapshot. If you want a deliberate restart at any time, choose New session; Tutor View will then report only the new turn history.

HOW DO I READ A FINISHED SESSION?
Let the student finish the problem first. Then open Tutor View: read the MAESTRO Lens for evidence, teaching move, and next watchpoint; use the history and topic rollups for patterns; export the counter-only report for a local debrief. These signals support the tutor—they are not a grade.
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


UPGRADE_STATE_FILES = (
    ".maestro-server.pid",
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


def create_shortcut(path: Path, target: Path, working_dir: Path, description: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    script = (
        "$w=New-Object -ComObject WScript.Shell;"
        f"$s=$w.CreateShortcut('{powershell_quote(path)}');"
        f"$s.TargetPath='{powershell_quote(target)}';"
        f"$s.WorkingDirectory='{powershell_quote(working_dir)}';"
        f"$s.IconLocation='{powershell_quote(target)},0';"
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


def finish_windows_install(target: Path, version: str) -> None:
    launcher = target / "Maestro.exe"
    for shortcut in shortcut_paths():
        create_shortcut(shortcut, launcher, target, "Launch MAESTRO")
    setup_copy = target / "Maestro Setup.exe"
    if Path(sys.executable).resolve() != setup_copy.resolve():
        shutil.copy2(sys.executable, setup_copy)
    register_uninstaller(target, version)


def uninstall(target: Path) -> int:
    root = tk.Tk()
    root.withdraw()
    if not messagebox.askyesno("Uninstall MAESTRO", "Remove MAESTRO from this computer?\n\nThe Ollama model will be kept."):
        return 0
    pid_path = target / ".maestro-server.pid"
    if pid_path.exists():
        try:
            subprocess.run(
                ["taskkill", "/PID", pid_path.read_text().strip(), "/T", "/F"],
                creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
        except Exception:
            pass
    for shortcut in shortcut_paths():
        shortcut.unlink(missing_ok=True)
    unregister_uninstaller()
    command = f'Start-Sleep -Seconds 2; Remove-Item -LiteralPath \'{powershell_quote(target)}\' -Recurse -Force'
    subprocess.Popen(
        ["powershell.exe", "-NoProfile", "-WindowStyle", "Hidden", "-Command", command],
        creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
    )
    messagebox.showinfo("MAESTRO", "MAESTRO was removed. The Ollama model was kept.")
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
    manifest = load_payload_manifest()
    required = [
        "server.js",
        "install.py",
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
    installed_files = 0
    try:
        verify_payload(payload_root(), manifest)
    except Exception as exc:
        integrity_error = str(exc)
    try:
        os.environ["MAESTRO_PACKAGED_INSTALL"] = "1"
        engine = load_install_engine(payload_root())
        if not callable(getattr(engine, "main", None)):
            raise RuntimeError("install.py does not expose main()")
    except Exception as exc:
        engine_import_error = f"{type(exc).__name__}: {exc}"
    launcher_report = report.with_name(f"{report.stem}-launcher.json")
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
                "MAESTRO_EXIT_AFTER_READY": "1",
                "PORT": str(port),
            })
            completed = subprocess.run(
                [str(installed_root / "Maestro.exe")],
                cwd=str(installed_root),
                env=launch_environment,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                timeout=120,
                check=False,
            )
            status = read_status_file(installed_root / ".maestro-launch-status.txt")
            installed_launch_state = status.get("state", "")
            if completed.returncode != 0:
                details = status.get("details", "")
                server_log = installed_root / ".maestro-server.log"
                tail = ""
                if server_log.is_file():
                    tail = "\n".join(
                        server_log.read_text(encoding="utf-8", errors="replace").splitlines()[-20:]
                    )
                raise RuntimeError(
                    f"installed Maestro.exe exited with code {completed.returncode}: "
                    f"{details or tail or 'no launch details'}"
                )
            if installed_launch_state != "running":
                raise RuntimeError(
                    "installed launcher never reached running state: "
                    + (status.get("details") or installed_launch_state or "no status")
                )
    except Exception as exc:
        installed_launch_error = f"{type(exc).__name__}: {exc}"

    result = {
        "ok": (
            not missing
            and expected == actual
            and not integrity_error
            and not engine_import_error
            and not launcher_import_error
            and not installed_launch_error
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
    }
    report.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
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
        self.root.geometry("820x610")
        self.root.resizable(False, False)
        self.root.configure(bg=PAPER)
        try:
            self.root.iconbitmap(str(asset_path("maestro.ico")))
        except Exception:
            pass
        self.root.protocol("WM_DELETE_WINDOW", self.on_close)
        self.logo = tk.PhotoImage(file=str(asset_path("maestro-mark.png"))).subsample(5, 5)
        self._build()

    def _build(self) -> None:
        left = tk.Frame(self.root, width=244, height=610, bg=TEAL)
        left.pack(side="left", fill="y")
        left.pack_propagate(False)
        tk.Label(left, image=self.logo, bg=TEAL).pack(pady=(48, 22))
        tk.Label(left, text="MAESTRO", bg=TEAL, fg=PAPER, font=("Segoe UI", 23, "bold")).pack()
        tk.Label(left, text="Local mathematics tutor", bg=TEAL, fg="#DDEBE7", font=("Segoe UI", 10)).pack(pady=(6, 0))
        tk.Frame(left, bg=GOLD, width=48, height=4).pack(pady=(28, 0))
        tk.Label(
            left,
            text="Private by default\nPowered by Ollama",
            justify="center",
            bg=TEAL,
            fg="#DDEBE7",
            font=("Segoe UI", 9),
        ).pack(side="bottom", pady=42)

        right = tk.Frame(self.root, bg=PAPER, padx=38, pady=34)
        right.pack(side="left", fill="both", expand=True)
        self.title = tk.Label(right, text="Ready to install", bg=PAPER, fg=INK, anchor="w", font=("Segoe UI", 22, "bold"))
        self.title.pack(fill="x")
        self.subtitle = tk.Label(
            right,
            text=f"MAESTRO {self.version} for Windows {self.manifest['architecture'].upper()}",
            bg=PAPER,
            fg=TEAL,
            anchor="w",
            font=("Segoe UI", 10, "bold"),
        )
        self.subtitle.pack(fill="x", pady=(5, 24))
        self.status = tk.Label(
            right,
            text=f"This installs MAESTRO, Node.js, Ollama, Gemma 3n E2B, and all {self.manifest['cartridge_count']} cartridges.",
            bg=PAPER,
            fg=INK,
            justify="left",
            anchor="nw",
            wraplength=445,
            font=("Segoe UI", 11),
        )
        self.status.pack(fill="x")
        self.detail = tk.Label(
            right,
            text="Installs for your Windows account only. No administrator password is required. Internet and approximately 12 GB of free space are required.",
            bg=PAPER,
            fg=MUTED,
            justify="left",
            anchor="nw",
            wraplength=445,
            font=("Segoe UI", 9),
        )
        self.detail.pack(fill="x", pady=(10, 14))

        story = tk.Frame(right, bg="#F2F6F3", padx=16, pady=13, highlightthickness=1, highlightbackground="#D7E4DE")
        story.pack(fill="x", pady=(0, 14))
        self.story_title = tk.Label(
            story,
            text=PHASE_STORIES["install"][0],
            bg="#F2F6F3",
            fg=TEAL,
            anchor="w",
            font=("Segoe UI", 10, "bold"),
        )
        self.story_title.pack(fill="x")
        self.story_copy = tk.Label(
            story,
            text=PHASE_STORIES["install"][1],
            bg="#F2F6F3",
            fg=INK,
            justify="left",
            anchor="w",
            wraplength=418,
            font=("Segoe UI", 9),
        )
        self.story_copy.pack(fill="x", pady=(5, 0))
        self.faq_button = tk.Button(
            story,
            text="What is MAESTRO?  Read the local FAQ →",
            command=self.show_faq,
            bg="#F2F6F3",
            fg=TERRACOTTA,
            activebackground="#F2F6F3",
            activeforeground="#A94E2D",
            relief="flat",
            anchor="w",
            padx=0,
            pady=4,
            font=("Segoe UI", 9, "bold"),
            cursor="hand2",
        )
        self.faq_button.pack(fill="x", pady=(7, 0))

        style = ttk.Style(self.root)
        style.theme_use("clam")
        style.configure("Maestro.Horizontal.TProgressbar", troughcolor=SOFT, background=TERRACOTTA, borderwidth=0, thickness=14)
        self.progress = ttk.Progressbar(right, style="Maestro.Horizontal.TProgressbar", maximum=100, mode="determinate")
        self.progress.pack(fill="x", pady=(4, 10))
        self.percent = tk.Label(right, text="", bg=PAPER, fg=MUTED, anchor="e", font=("Segoe UI", 9, "bold"))
        self.percent.pack(fill="x")

        tk.Frame(right, bg="#D9E1DC", height=1).pack(fill="x", pady=(28, 18))
        self.path_label = tk.Label(right, text=f"Install location\n{self.target}", bg=PAPER, fg=MUTED, justify="left", anchor="w", font=("Segoe UI", 8))
        self.path_label.pack(fill="x")
        buttons = tk.Frame(right, bg=PAPER)
        buttons.pack(side="bottom", fill="x")
        self.cancel_button = tk.Button(
            buttons,
            text="Cancel",
            command=self.on_close,
            bg="#EEF1ED",
            fg=INK,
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
            bg=TERRACOTTA,
            fg="white",
            activebackground="#A94E2D",
            activeforeground="white",
            relief="flat",
            padx=24,
            pady=9,
            font=("Segoe UI", 10, "bold"),
        )
        self.install_button.pack(side="right", padx=(0, 10))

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
            "AI model": "Downloading Gemma 3n E2B...",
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
        return uninstall(target)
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
