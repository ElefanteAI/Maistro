#!/usr/bin/env python3
from __future__ import annotations

import importlib.util
import json
import os
import re
import shutil
import subprocess
import sys
import time
import traceback
import typing
import urllib.parse
import urllib.request
import webbrowser
from pathlib import Path

import maestro_model_ownership


def application_root() -> Path:
    if getattr(sys, "frozen", False):
        return Path(sys.executable).resolve().parent
    return Path(__file__).resolve().parents[2]


def prepend_runtime_paths(root: Path) -> None:
    ollama_root = root / "runtime" / "ollama"
    ollama_dirs = [path.parent for path in ollama_root.rglob("ollama.exe")] if ollama_root.exists() else []
    paths = [root / "runtime" / "node", ollama_root, *ollama_dirs]
    current = os.environ.get("PATH", "")
    os.environ["PATH"] = os.pathsep.join([*(str(path) for path in paths if path.exists()), current])


def load_start(root: Path):
    path = root / "start.py"
    spec = importlib.util.spec_from_file_location("maestro_packaged_start", path)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"Cannot load {path}")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def show_error(message: str) -> None:
    try:
        import tkinter.messagebox as messagebox

        messagebox.showerror("MAESTRO", message)
    except Exception:
        pass


def show_info(message: str) -> None:
    try:
        import tkinter.messagebox as messagebox

        messagebox.showinfo("MAESTRO", message)
    except Exception:
        pass


def self_test(root: Path, report: Path) -> int:
    engine_import_error = ""
    try:
        engine = load_start(root)
        if not callable(getattr(engine, "main", None)):
            raise RuntimeError("start.py does not expose main()")
    except Exception as exc:
        engine_import_error = f"{type(exc).__name__}: {exc}"
    result = {
        "ok": not engine_import_error,
        "engine_import_error": engine_import_error,
    }
    report.parent.mkdir(parents=True, exist_ok=True)
    report.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    return 0 if result["ok"] else 1


def main() -> int:
    root = application_root()
    root.mkdir(parents=True, exist_ok=True)
    if len(sys.argv) == 3 and sys.argv[1] == "--self-test":
        return self_test(root, Path(sys.argv[2]).resolve())
    log_path = root / ".maestro-launcher-wrapper.log"
    with log_path.open("a", encoding="utf-8") as log:
        sys.stdout = log
        sys.stderr = log
        try:
            prepend_runtime_paths(root)
            os.chdir(root)
            result = int(load_start(root).main())
            if (
                "--stop" in sys.argv[1:]
                and result == 0
                and os.environ.get("MAESTRO_SUPPRESS_STOP_CONFIRMATION") != "1"
            ):
                show_info("MAESTRO is fully stopped.\n\nIts local server and MAESTRO-owned background processes are closed.")
            if result and os.environ.get("MAESTRO_LAUNCH_SELF_TEST") != "1":
                show_error(f"MAESTRO could not start.\n\nSee {root / '.maestro-launch.log'}")
            return result
        except Exception:
            traceback.print_exc(file=log)
            show_error(f"MAESTRO could not start.\n\nSee {log_path}")
            return 1


if __name__ == "__main__":
    raise SystemExit(main())
