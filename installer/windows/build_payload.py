#!/usr/bin/env python3
from __future__ import annotations

import argparse
import hashlib
import json
import shutil
import subprocess
import tempfile
import urllib.request
import zipfile
from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]
WINDOWS_DIR = Path(__file__).resolve().parent
RUNTIME_MANIFEST = WINDOWS_DIR / "runtime-manifest.json"
PAYLOAD_FILES = [
    ".env.example",
    "install.py",
    "maestro_model_ownership.py",
    "start.py",
    "start.bat",
    "server.js",
    "package.json",
    "package-lock.json",
]
PAYLOAD_DIRS = [
    "lib",
    "student-engine",
    "public",
    "data/cartridges",
    "data/certification",
    "data/diagrams",
    "data/i18n",
    "data/images",
    "data/providers",
]


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def download(url: str, expected_sha256: str, destination: Path) -> None:
    with urllib.request.urlopen(url, timeout=60) as response, destination.open("wb") as output:
        shutil.copyfileobj(response, output)
    actual = sha256(destination)
    if actual != expected_sha256:
        raise RuntimeError(f"download hash mismatch for {url}: {actual}")


def copy_runtime_source(output: Path) -> None:
    for relative in PAYLOAD_FILES:
        source = ROOT / relative
        destination = output / relative
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(source, destination)
    for relative in PAYLOAD_DIRS:
        source = ROOT / relative
        destination = output / relative
        ignore = shutil.ignore_patterns("results", "__pycache__", "*.pyc") if relative == "student-engine" else None
        shutil.copytree(source, destination, dirs_exist_ok=True, ignore=ignore)
    manifest_destination = output / "installer" / "windows" / RUNTIME_MANIFEST.name
    manifest_destination.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(RUNTIME_MANIFEST, manifest_destination)


def install_dependencies(output: Path) -> None:
    npm = "npm.cmd" if shutil.which("npm.cmd") else "npm"
    subprocess.run(
        [npm, "ci", "--omit=dev", "--ignore-scripts", "--no-audit", "--no-fund"],
        cwd=output,
        check=True,
    )


def install_portable_node(output: Path, arch: str, runtime: dict) -> None:
    asset = runtime["node"]["assets"][arch]
    with tempfile.TemporaryDirectory(prefix="maestro-node-") as temp:
        archive = Path(temp) / "node.zip"
        extracted = Path(temp) / "extracted"
        download(asset["url"], asset["sha256"], archive)
        with zipfile.ZipFile(archive) as bundle:
            bundle.extractall(extracted)
        roots = [path for path in extracted.iterdir() if path.is_dir()]
        if len(roots) != 1 or not (roots[0] / "node.exe").exists():
            raise RuntimeError("portable Node archive has an unexpected layout")
        shutil.copytree(roots[0], output / "runtime" / "node", dirs_exist_ok=True)


def write_payload_manifest(output: Path, arch: str, launcher: Path) -> None:
    package = json.loads((output / "package.json").read_text(encoding="utf-8"))
    launcher_target = output / "Maestro.exe"
    shutil.copy2(launcher, launcher_target)
    entries = []
    for path in sorted(output.rglob("*")):
        if path.is_file() and path.name != "payload-manifest.json":
            entries.append({
                "path": path.relative_to(output).as_posix(),
                "bytes": path.stat().st_size,
                "sha256": sha256(path),
            })
    manifest = {
        "schema_version": "maestro-windows-payload-v1",
        "maestro_version": package["version"],
        "architecture": arch,
        "cartridge_count": len(list((output / "data" / "cartridges").rglob("*.json"))),
        "files": entries,
        "total_bytes": sum(entry["bytes"] for entry in entries),
    }
    (output / "payload-manifest.json").write_text(
        json.dumps(manifest, indent=2) + "\n",
        encoding="utf-8",
    )


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser()
    parser.add_argument("--arch", choices=["x64", "arm64"], required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--launcher", type=Path, required=True)
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    output = args.output.resolve()
    if output.exists():
        shutil.rmtree(output)
    output.mkdir(parents=True)
    runtime = json.loads(RUNTIME_MANIFEST.read_text(encoding="utf-8"))
    copy_runtime_source(output)
    install_dependencies(output)
    install_portable_node(output, args.arch, runtime)
    write_payload_manifest(output, args.arch, args.launcher.resolve())
    print(f"WINDOWS PAYLOAD: GREEN ({args.arch}; {output})")


if __name__ == "__main__":
    main()
