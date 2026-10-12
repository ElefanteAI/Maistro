# -*- mode: python ; coding: utf-8 -*-


a = Analysis(
    ['installer\\windows\\maestro_installer.py'],
    pathex=['.'],
    binaries=[],
    datas=[('C:\\Users\\PC-02\\Documents\\Maistro\\tmp\\expert-build-6.11.0-a44\\payload', 'payload'), ('installer\\windows\\assets', 'assets')],
    hiddenimports=['urllib.request'],
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=[],
    noarchive=False,
    optimize=0,
)
pyz = PYZ(a.pure)

exe = EXE(
    pyz,
    a.scripts,
    a.binaries,
    a.datas,
    [],
    name='Maestro-6.11.0-Windows-x64-Setup',
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=True,
    upx_exclude=[],
    runtime_tmpdir=None,
    console=False,
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
    version='tmp\\expert-build-6.11.0-a40\\setup-version.txt',
    icon=['installer\\windows\\assets\\maestro.ico'],
)
