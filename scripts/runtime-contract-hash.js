#!/usr/bin/env node

import { runtimeContractFiles, runtimeContractSha256 } from '../lib/runtime-contract-hash.js';

if (process.argv.includes('--files')) console.log(runtimeContractFiles().join('\n'));
else console.log(runtimeContractSha256());
