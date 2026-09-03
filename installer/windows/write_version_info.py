#!/usr/bin/env python3
from __future__ import annotations

import argparse
import json
from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]


def parse_version(value: str) -> tuple[int, int, int, int]:
    parts = value.split(".")
    if len(parts) != 3 or not all(part.isdigit() for part in parts):
        raise ValueError(f"unsupported package version: {value}")
    return int(parts[0]), int(parts[1]), int(parts[2]), 0


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--kind", choices=["setup", "launcher"], required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()

    package = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))
    version = package["version"]
    numeric = parse_version(version)
    if args.kind == "setup":
        description = "MAESTRO Windows Setup"
        internal_name = "MaestroSetup"
        original_name = "Maestro Setup.exe"
    else:
        description = "MAESTRO Launcher"
        internal_name = "Maestro"
        original_name = "Maestro.exe"

    text = f"""VSVersionInfo(
  ffi=FixedFileInfo(filevers={numeric}, prodvers={numeric}, mask=0x3f, flags=0x0, OS=0x40004, fileType=0x1, subtype=0x0, date=(0, 0)),
  kids=[StringFileInfo([StringTable('040904B0', [
    StringStruct('CompanyName', 'LUMIA&SUBIABRE'),
    StringStruct('FileDescription', '{description}'),
    StringStruct('FileVersion', '{version}'),
    StringStruct('InternalName', '{internal_name}'),
    StringStruct('LegalCopyright', 'Copyright © 2026 LUMIA&SUBIABRE. All rights reserved.'),
    StringStruct('OriginalFilename', '{original_name}'),
    StringStruct('ProductName', 'MAESTRO'),
    StringStruct('ProductVersion', '{version}')
  ])]), VarFileInfo([VarStruct('Translation', [1033, 1200])])]
)"""
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(text + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
