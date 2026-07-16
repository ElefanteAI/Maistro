#!/usr/bin/env node

import { probeMobileEndpoint } from '../lib/mobile-endpoint-preflight.js';

function parseArgs(argv) {
  const args = { baseUrl: null, model: null, platform: null, timeoutMs: 15000 };
  for (let index = 0; index < argv.length; index++) {
    const arg = argv[index];
    if (arg === '--base') args.baseUrl = argv[++index];
    else if (arg === '--model') args.model = argv[++index];
    else if (arg === '--platform') args.platform = argv[++index];
    else if (arg === '--timeout-ms') args.timeoutMs = Number(argv[++index]);
    else throw new Error(`Unknown argument: ${arg}`);
  }
  if (!args.baseUrl || !args.model || !args.platform) {
    throw new Error('Usage: --base http://127.0.0.1:<port> --model <model> --platform <android|ios>');
  }
  if (!Number.isFinite(args.timeoutMs) || args.timeoutMs <= 0) throw new Error('--timeout-ms must be positive');
  return args;
}

const args = parseArgs(process.argv.slice(2));
console.log(JSON.stringify(await probeMobileEndpoint(args), null, 2));
