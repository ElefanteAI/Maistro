#!/usr/bin/env python3
from __future__ import annotations

import ast
import hashlib
import importlib.util
import json
import os
import re
import struct
import sys
import tempfile
import types
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
WINDOWS = ROOT / "installer" / "windows"


def require(condition: bool, message: str) -> None:
    if not condition:
        raise AssertionError(message)


def load_installer_contract_module():
    # This verifier exercises non-GUI payload functions on Linux CI. Native
    # Windows packaging remains responsible for proving the real Tk runtime.
    tkinter = types.ModuleType("tkinter")
    tkinter.Tk = type("Tk", (), {})
    tkinter.messagebox = types.ModuleType("tkinter.messagebox")
    tkinter.ttk = types.ModuleType("tkinter.ttk")
    sys.modules["tkinter"] = tkinter
    sys.modules["tkinter.messagebox"] = tkinter.messagebox
    sys.modules["tkinter.ttk"] = tkinter.ttk

    spec = importlib.util.spec_from_file_location("maestro_installer_contract", WINDOWS / "maestro_installer.py")
    require(spec is not None and spec.loader is not None, "cannot load installer module")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def load_install_engine_contract_module():
    previous = os.environ.get("MAESTRO_PACKAGED_INSTALL")
    os.environ["MAESTRO_PACKAGED_INSTALL"] = "1"
    try:
        spec = importlib.util.spec_from_file_location("maestro_install_engine_contract", ROOT / "install.py")
        require(spec is not None and spec.loader is not None, "cannot load shared install engine")
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        return module
    finally:
        if previous is None:
            os.environ.pop("MAESTRO_PACKAGED_INSTALL", None)
        else:
            os.environ["MAESTRO_PACKAGED_INSTALL"] = previous


def load_start_contract_module():
    spec = importlib.util.spec_from_file_location("maestro_start_contract", ROOT / "start.py")
    require(spec is not None and spec.loader is not None, "cannot load shared start engine")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def main() -> int:
    package = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))
    runtime = json.loads((WINDOWS / "runtime-manifest.json").read_text(encoding="utf-8"))
    require(runtime["schema_version"] == "maestro-windows-runtime-v1", "runtime schema changed")
    require(set(runtime["node"]["assets"]) == {"x64", "arm64"}, "Node assets must cover x64 and ARM64")
    require(set(runtime["ollama"]["assets"]) == {"x64", "arm64"}, "Ollama assets must cover x64 and ARM64")
    require(runtime["model"]["name"] == "gemma3n:e2b", "installer model differs from release baseline")

    sha_pattern = re.compile(r"^[0-9a-f]{64}$")
    for family in ("node", "ollama"):
        for arch, asset in runtime[family]["assets"].items():
            require(asset["url"].startswith("https://"), f"{family}/{arch} URL must use HTTPS")
            require(bool(sha_pattern.fullmatch(asset["sha256"])), f"{family}/{arch} SHA-256 is invalid")
    for arch, asset in runtime["ollama"]["assets"].items():
        require(asset.get("install_scope") in {"current-user", "embedded"}, f"ollama/{arch} is not approved for standard-user installation")
    require(bool(sha_pattern.fullmatch(runtime["model"]["expected_digest"])), "model digest is invalid")

    for relative in (
        "maestro_installer.py",
        "maestro_launcher.py",
        "build_payload.py",
        "write_version_info.py",
        "generate_brand_assets.py",
    ):
        ast.parse((WINDOWS / relative).read_text(encoding="utf-8"), filename=relative)

    installer_source = (WINDOWS / "maestro_installer.py").read_text(encoding="utf-8")
    brand_source = (WINDOWS / "generate_brand_assets.py").read_text(encoding="utf-8")
    version_info_source = (WINDOWS / "write_version_info.py").read_text(encoding="utf-8")
    launcher_source = (WINDOWS / "maestro_launcher.py").read_text(encoding="utf-8")
    start_source = (ROOT / "start.py").read_text(encoding="utf-8")
    server_source = (ROOT / "server.js").read_text(encoding="utf-8")
    engine_source = (ROOT / "install.py").read_text(encoding="utf-8")
    workflow = (ROOT / ".github" / "workflows" / "windows-installer.yml").read_text(encoding="utf-8")
    payload_builder = (WINDOWS / "build_payload.py").read_text(encoding="utf-8")
    require('"student-engine",' in payload_builder, "Windows payload omits student-engine runtime")
    require((ROOT / "student-engine" / "run.js").is_file(), "student-engine/run.js is missing from source")
    require((ROOT / "student-engine" / "report.js").is_file(), "student-engine/report.js is missing from source")

    payload_spec = importlib.util.spec_from_file_location("maestro_payload_contract", WINDOWS / "build_payload.py")
    require(payload_spec is not None and payload_spec.loader is not None, "cannot load payload builder")
    payload_module = importlib.util.module_from_spec(payload_spec)
    payload_spec.loader.exec_module(payload_module)
    with tempfile.TemporaryDirectory(prefix="maestro-payload-contract-") as payload_temp:
        payload_root = Path(payload_temp)
        payload_module.copy_runtime_source(payload_root)
        require((payload_root / "student-engine" / "run.js").is_file(), "Windows payload omits student-engine/run.js")
        require((payload_root / "student-engine" / "report.js").is_file(), "Windows payload omits student-engine/report.js")
    for phase in ("Node.js", "Project dependencies", "Ollama", "AI model", "Configuration", "Launch"):
        require(f'"{phase}"' in installer_source, f"GUI has no progress mapping for {phase}")
    require("MAESTRO_PACKAGED_INSTALL" in installer_source and "MAESTRO_PACKAGED_INSTALL" in engine_source, "packaged engine contract missing")
    require("MAESTRO_DEFER_LAUNCH" in installer_source and "MAESTRO_DEFER_LAUNCH" in engine_source, "launch handoff contract missing")
    require("if PACKAGED_INSTALL:" in engine_source and "return _PlainConsole" in engine_source, "packaged engine must not bootstrap Python packages")
    require("47 cartridges" not in installer_source, "graphical installer must derive the cartridge count from its payload")
    require("windows-11-arm" in workflow and "windows-2022" in workflow, "native x64/ARM64 build matrix missing")
    require("--uac-admin" not in workflow, "per-user Windows setup must not request Administrator elevation")
    require("--self-test" in workflow, "Windows setup self-test missing")
    require('INSTALL_SCOPE = "current-user"' in installer_source, "Windows installer scope must remain per-user")
    require('PUBLISHER = "LUMIA&SUBIABRE"' in installer_source, "Windows installer publisher identity drifted")
    require('COPYRIGHT = "© 2026 LUMIA&SUBIABRE"' in installer_source, "Windows installer copyright is missing")
    require("STAGE_LABELS" in installer_source and "update_stage_rail" in installer_source, "minimalist installer stage rail is missing")
    for guide_section in ("The learning loop", "Tutor View", "Evidence", "Personas & recovery", "Privacy", "Québec context", "Install & repair"):
        require(guide_section in installer_source, f"installer product guide omits {guide_section}")
    require("TERRACOTTA" not in brand_source and "GOLD" not in brand_source, "minimalist mark regained ornamental colors")
    require("LUMIA&SUBIABRE" in version_info_source, "Windows version metadata publisher identity drifted")
    require("LOCALAPPDATA" in installer_source and "HKEY_CURRENT_USER" in installer_source, "Windows installer must use user-owned paths and registration")
    require("if IS_WINDOWS and not PACKAGED_INSTALL and not is_windows_admin():" in engine_source, "packaged install engine must allow standard Windows users")
    require('asset.get("install_scope") not in {"current-user", "embedded"}' in engine_source, "Ollama runtime scope is not enforced")
    require("tempfile.mkdtemp" in engine_source, "Ollama downloads must use a collision-free temporary directory")
    require('wait_for_command("ollama")' in engine_source, "x64 Ollama installation must wait for the per-user command to become available")
    require("--hidden-import urllib.request" in workflow, "packaged engine urllib.request import is not bundled")
    require("MAESTRO_SELF_TEST" in workflow and "Test-Path" in workflow, "packaged self-test report is not fail-closed")
    require("report.install_scope -ne 'current-user'" in workflow, "native packaged self-test does not enforce current-user scope")
    require("report.installed_launch_state -ne 'running'" in workflow, "native build is not gated on installed server health")
    require("report.installed_stop_state -ne 'stopped'" in workflow, "native build is not gated on clean shutdown")
    require("report.installed_files -ne $report.payload_files" in workflow, "native build is not gated on installed payload completeness")
    require("engine_import_error" in installer_source, "packaged self-test does not import the real install engine")
    require("launcher_import_error" in installer_source, "packaged self-test does not execute the real launcher")
    require('"student-engine/run.js"' in installer_source, "packaged self-test does not require the student engine")
    require("verify_payload(self.target, self.manifest)" in installer_source, "installed payload is not verified after copy")
    require("installed_launch_error" in installer_source, "packaged self-test does not start the installed launcher")
    require("installed_launch_state" in installer_source, "installed launch state is not reported")
    require("installed_stop_error" in installer_source, "packaged self-test does not exercise Stop MAESTRO")
    require("installed_stop_state" in installer_source, "installed shutdown state is not reported")
    require("MAESTRO_LAUNCH_SELF_TEST" in installer_source and "MAESTRO_LAUNCH_SELF_TEST" in start_source, "installed launch self-test contract missing")
    require("MAESTRO_SUPPRESS_BROWSER" in installer_source and "MAESTRO_SUPPRESS_BROWSER" in start_source, "browser handoff is not exercised by CI")
    require('"--stop"' in installer_source and '"--stop"' in launcher_source and '"--stop"' in start_source, "shared Stop MAESTRO command is missing")
    require("Stop MAESTRO.lnk" in installer_source and "stop_shortcut_path" in installer_source, "Start menu shutdown shortcut is missing")
    require("request_installed_stop" in installer_source, "repair and uninstall do not reuse Stop MAESTRO")
    require(".maestro-ollama.pid" in installer_source and ".maestro-ollama.pid" in start_source, "MAESTRO-owned Ollama lifecycle is not tracked")
    require(".maestro-server.log" in start_source, "server failures are not captured for users")
    require("wait_for_replacement_server" in start_source, "planned relaunch can still surface a false crash dialog")
    require("handed off cleanly to replacement" in start_source, "planned relaunch is not recorded as a clean handoff")
    require("stop_previous_install_processes" in installer_source, "repair does not stop prior MAESTRO processes")
    require("previous_runtime_pids" in installer_source, "repair does not detect Python/Node MAESTRO runtimes")
    require("archive_previous_state" in installer_source and ".maestro-previous-runs" in installer_source, "repair does not preserve prior runtime traces")
    require("def append_log" in installer_source and ".maestro-setup.log" in installer_source, "early installer diagnostics are undefined")
    require("self.root.after(250, self.poll_prepare)" in installer_source, "preparation result is not polled from the Tk main thread")
    require("def poll_launch" in installer_source and "def _monitor_launch" not in installer_source, "launch readiness still mutates Tk from a worker thread")
    require("resumed_from_snapshot" in server_source, "start payload does not expose resumable-session state")
    require('local_app_data / "Programs" / "Ollama"' in start_source, "fresh launcher cannot find per-user Ollama")
    require("PYINSTALLER_RESET_ENVIRONMENT" in installer_source, "nested frozen launcher must start with an independent PyInstaller runtime")
    require('message = f"{type(exc).__name__}: {details}"' in installer_source, "graphical installer must expose actionable engine errors")
    require("WriteAllText" in workflow and "UTF8Encoding" in workflow, "checksum output must be portable UTF-8/LF")
    require("WINDOWS_SIGNING_PFX_BASE64" in workflow and "sign.ps1" in workflow, "Authenticode signing gate missing")
    require("require_signing" in workflow and "REQUIRE_SIGNING_INPUT" in workflow, "signed candidate gate missing")
    require("partner_draft_tag" in workflow, "private partner draft delivery input missing")
    require("Unsigned installers may only be attached to a private draft release" in workflow, "unsigned partner delivery must fail closed outside draft releases")
    require("EXPECTED_TARGET_SHA" in workflow and "release.targetCommitish" in workflow, "partner draft delivery is not bound to the exact workflow commit")
    require("draftTargetSha -ne $env:EXPECTED_TARGET_SHA" in workflow, "partner draft target mismatch does not fail closed")
    require("inputs.partner_draft_tag == ''" in workflow, "private partner delivery must bypass temporary artifact storage")
    signing = (WINDOWS / "sign.ps1").read_text(encoding="utf-8")
    require("RequireSignature" in signing and "signtool" in signing, "tagged release signing must fail closed")

    def imported_modules(source: str) -> set[str]:
        modules: set[str] = set()
        for node in ast.walk(ast.parse(source)):
            if isinstance(node, ast.Import):
                modules.update(alias.name for alias in node.names)
            elif isinstance(node, ast.ImportFrom) and node.module:
                modules.add(node.module)
        return modules

    start_imports = imported_modules(start_source) - {"__future__"}
    launcher_imports = imported_modules(launcher_source)
    missing_launcher_imports = sorted(start_imports - launcher_imports)
    require(not missing_launcher_imports, f"frozen launcher omits start.py imports: {', '.join(missing_launcher_imports)}")
    require("--self-test" in launcher_source, "packaged launcher import self-test is missing")

    def png_dimensions(path: Path) -> tuple[int, int]:
        data = path.read_bytes()[:24]
        require(data[:8] == b"\x89PNG\r\n\x1a\n", f"{path.name} is not a PNG")
        return struct.unpack(">II", data[16:24])

    mark_width, mark_height = png_dimensions(WINDOWS / "assets" / "maestro-mark.png")
    banner_width, banner_height = png_dimensions(WINDOWS / "assets" / "maestro-banner.png")
    require(mark_width == mark_height and mark_width >= 512, "installer mark must be square and high resolution")
    require(banner_width >= 760 and banner_height >= 220, "installer banner is too small")
    icon_hash = hashlib.sha256((WINDOWS / "assets" / "maestro.ico").read_bytes()).hexdigest()
    require(bool(sha_pattern.fullmatch(icon_hash)), "installer icon missing")

    module = load_installer_contract_module()
    with tempfile.TemporaryDirectory(prefix="maestro-installer-contract-") as temp_value:
        temp = Path(temp_value)
        source = temp / "source"
        target = temp / "target"
        module.default_install_root = lambda: target
        module.append_log("contract probe")
        require((target / ".maestro-setup.log").is_file(), "early installer diagnostic log was not created")
        (source / "data" / "session-insights").mkdir(parents=True)
        (source / ".env").write_text("new=true\n", encoding="utf-8")
        (source / "server.js").write_text("new server\n", encoding="utf-8")
        (source / "data" / "session-insights" / "new.json").write_text("{}\n", encoding="utf-8")
        (target / "data" / "session-insights").mkdir(parents=True)
        (target / ".env").write_text("preserved=true\n", encoding="utf-8")
        (target / "data" / "session-insights" / "existing.json").write_text("{}\n", encoding="utf-8")
        module.copy_payload(source, target)
        require((target / ".env").read_text(encoding="utf-8") == "preserved=true\n", "repair replaced .env")
        require((target / "data" / "session-insights" / "existing.json").exists(), "repair removed session insights")
        require(not (target / "data" / "session-insights" / "new.json").exists(), "payload overwrote session insights")
        require((target / "server.js").read_text(encoding="utf-8") == "new server\n", "repair did not update runtime files")

        checked = temp / "checked.txt"
        checked.write_text("verified\n", encoding="utf-8")
        manifest = {"files": [{"path": "checked.txt", "bytes": checked.stat().st_size, "sha256": module.sha256_file(checked)}]}
        module.verify_payload(temp, manifest)
        checked.write_text("tampered\n", encoding="utf-8")
        try:
            module.verify_payload(temp, manifest)
        except RuntimeError:
            pass
        else:
            raise AssertionError("payload tampering was not rejected")

    start = load_start_contract_module()
    with tempfile.TemporaryDirectory(prefix="maestro-stop-contract-") as temp_value:
        stop_root = Path(temp_value)
        start.LAUNCH_LOG_PATH = stop_root / ".maestro-launch.log"
        start.LAUNCH_STATUS_PATH = stop_root / ".maestro-launch-status.txt"
        start.SERVER_PID_PATH = stop_root / ".maestro-server.pid"
        start.OLLAMA_PID_PATH = stop_root / ".maestro-ollama.pid"
        start.STOP_REQUEST_PATH = stop_root / ".maestro-stop-request"
        start.SERVER_PID_PATH.write_text("111\n", encoding="utf-8")
        start.OLLAMA_PID_PATH.write_text("222\n", encoding="utf-8")
        active_pids = {111, 222, 333}
        start.find_listening_pids = lambda _port: [111] if 111 in active_pids else []
        start.process_is_maestro_server = lambda pid: pid == 111 and pid in active_pids
        start.process_is_owned_ollama = lambda pid: pid == 222 and pid in active_pids
        start.maestro_runtime_pids = lambda: [333] if 333 in active_pids else []
        monotonic_values = iter([0, 4])
        start.time.monotonic = lambda: next(monotonic_values, 4)
        stopped_pids: list[int] = []
        def stop_test_pid(pid: int) -> bool:
            stopped_pids.append(pid)
            active_pids.discard(pid)
            return True
        start.stop_pid_tree = stop_test_pid
        require(start.stop_maestro(3001) == 0, "shared Stop MAESTRO engine reported failure")
        require(set(stopped_pids) == {111, 222, 333}, "shared shutdown omitted an owned process")
        require(not start.SERVER_PID_PATH.exists(), "shared shutdown left the server PID file")
        require(not start.OLLAMA_PID_PATH.exists(), "shared shutdown left the Ollama ownership PID file")
        require(start.STOP_REQUEST_PATH.exists(), "shared shutdown did not signal the waiting launcher")
        status = start.LAUNCH_STATUS_PATH.read_text(encoding="utf-8")
        require("state=stopped" in status, "shared shutdown did not report stopped state")

    engine = load_install_engine_contract_module()
    engine.time.sleep = lambda _: None

    class LockedDownload:
        name = "ollama-test.exe"

        def __init__(self, locked_attempts: int) -> None:
            self.locked_attempts = locked_attempts
            self.calls = 0

        def unlink(self, missing_ok: bool = False) -> None:
            self.calls += 1
            if self.calls <= self.locked_attempts:
                raise PermissionError("file is still in use")

    released = LockedDownload(locked_attempts=1)
    require(engine.remove_temporary_download(released, attempts=2, delay=0), "temporary Ollama cleanup did not retry a transient Windows lock")
    warnings: list[str] = []
    engine.warn = warnings.append
    locked = LockedDownload(locked_attempts=2)
    require(not engine.remove_temporary_download(locked, attempts=2, delay=0), "persistent temporary-file lock must be deferred")
    require(bool(warnings), "deferred temporary-file cleanup must be logged as a warning")

    print(f"WINDOWS INSTALLER CONTRACT: GREEN (MAESTRO {package['version']}; x64 + ARM64)")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:
        print(f"WINDOWS INSTALLER CONTRACT: RED ({exc})", file=sys.stderr)
        raise
