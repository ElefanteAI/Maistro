"""Launch an isolated synthetic-only MAESTRO development server.

Hermes refreshes its own Nous credentials; keys go only to the child environment,
never command arguments, files, model messages or printed output. This launcher
does not transmit cartridge data: server-owned admission controls every turn.
"""
import argparse
import contextlib
import json
import os
from pathlib import Path
import subprocess
import sys
from urllib.parse import urlsplit


NOUS_API_BASE_URL = 'https://inference-api.nousresearch.com/v1'


def resolve_development_credentials():
    # A caller may inject the already-authorized Nous API key into this
    # isolated process. This path avoids importing Hermes' optional YAML
    # resolver when its Python dependencies are unavailable.
    configured_key = os.environ.get('MAESTRO_DEV_NOUS_KEY', '').strip()
    if configured_key:
        if not configured_key.startswith('sk-nous-'):
            raise ValueError('Invalid process-only Nous API key')
        return {'api_key': configured_key, 'base_url': NOUS_API_BASE_URL}

    from hermes_cli.auth_nous import resolve_nous_runtime_credentials
    return resolve_nous_runtime_credentials(timeout_seconds=15)


def validate_current_manifest(node, root, manifest):
    validator = (
        "import { readFileSync } from 'node:fs'; "
        "import { validateHermesRequestedLimits } from './scripts/hermes-config.mjs'; "
        "validateHermesRequestedLimits(JSON.parse(readFileSync(0, 'utf8')));"
    )
    result = subprocess.run(
        [node, '--input-type=module', '-e', validator],
        cwd=root,
        input=json.dumps(manifest),
        text=True,
        capture_output=True,
        timeout=15,
        check=False,
    )
    if result.returncode != 0:
        raise ValueError('Run authorization does not match the current one-case policy')


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--manifest', required=True)
    parser.add_argument('--node', required=True)
    parser.add_argument('--port', required=True, type=int)
    args = parser.parse_args()
    if not 1024 <= args.port <= 65535 or args.port in (3001, 3011):
        raise ValueError('Use a separate diagnostic port')
    root = Path(__file__).resolve().parent.parent
    path = (root / args.manifest).resolve()
    path.relative_to(root / 'data' / 'benchmarks' / 'bank-recordings')
    manifest = json.loads(path.read_text(encoding='utf-8'))
    if (manifest.get('purpose') != 'single_activity_validation'
            or manifest.get('remote_service') != 'nous'
            or manifest.get('qualification') is not False):
        raise ValueError('Missing synthetic curriculum authorization')
    validate_current_manifest(args.node, root, manifest)
    hermes = Path(os.environ['LOCALAPPDATA']) / 'hermes'
    os.environ['HERMES_HOME'] = str(hermes)
    sys.path.insert(0, str(hermes / 'hermes-agent'))
    with open(os.devnull, 'w') as sink, contextlib.redirect_stdout(sink), contextlib.redirect_stderr(sink):
        credentials = resolve_development_credentials()
    url = urlsplit(credentials['base_url'])
    if url.scheme != 'https' or url.hostname != 'inference-api.nousresearch.com' or url.path.rstrip('/') != '/v1':
        raise ValueError('Unexpected Hermes inference endpoint')
    env = {**os.environ, 'PORT': str(args.port), 'MAESTRO_DEVELOPMENT_TUTOR': 'hermes',
           'MAESTRO_DEV_RUN_AUTHORIZATION': str(path), 'MAESTRO_DEV_NOUS_KEY': credentials['api_key'],
           'MAESTRO_TUTOR_PROFILE': 'development'}
    print(f'Starting synthetic-only development server on port {args.port}', flush=True)
    return subprocess.call([args.node, 'server.js'], cwd=root, env=env)


if __name__ == '__main__':
    try:
        sys.exit(main())
    except Exception as error:
        # Never print auth exception text, bearer tokens or the environment.
        print(f'Development launch failed: {type(error).__name__}', file=sys.stderr)
        sys.exit(1)
