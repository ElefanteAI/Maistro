import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
const result = spawnSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File',
  resolve('data/development-factory/evidence/r6-02-signature.ps1'), '-Target',
  resolve('dist/Maestro-6.10.2-Windows-x64-Setup.exe')], { encoding: 'utf8', windowsHide: true });
console.log(JSON.stringify({ status: result.status, stdout: result.stdout, stderr: result.stderr,
  error: result.error?.message }, null, 2));
