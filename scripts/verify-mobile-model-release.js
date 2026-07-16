#!/usr/bin/env node

import assert from 'node:assert/strict';
import fs from 'node:fs';
import { evaluateMobileModelRelease } from '../lib/mobile-model-release.js';

function parseArgs(argv) {
  const args = { android: null, ios: null, model: null };
  for (let index = 0; index < argv.length; index++) {
    const arg = argv[index];
    if (arg === '--android') args.android = argv[++index];
    else if (arg === '--ios') args.ios = argv[++index];
    else if (arg === '--model') args.model = argv[++index];
    else throw new Error(`Unknown argument: ${arg}`);
  }
  return args;
}

function syntheticArtifact(platform) {
  return {
    schema_version: 'maestro-local-model-comparison-v1',
    role: 'mobile_device_gate',
    candidate: {
      model: 'google/gemma-3n-E2B-it-litert-lm',
      provider: 'device_local_openai_compatible',
    },
    inputs: {
      corpus_sha256: 'corpus',
      runtime_sha256: 'runtime',
      mobile_metrics_source: 'device_loopback_bridge',
    },
    device_metrics: {
      platform,
      device_model: `${platform}-reference-device`,
      runtime: `LiteRT-LM ${platform}`,
      model_sha256: 'a'.repeat(64),
    },
    summary: {
      interactions_completed: 300,
      core_gate: { pass: true },
      mobile_gate: { pass: true },
      desktop_selection_eligible: true,
      mobile_selection_eligible: true,
      selection_eligible: true,
    },
  };
}

const clean = evaluateMobileModelRelease({
  androidArtifact: syntheticArtifact('android'),
  iosArtifact: syntheticArtifact('ios'),
  expectedModel: 'google/gemma-3n-E2B-it-litert-lm',
});
assert.equal(clean.pass, true);
const missingIos = evaluateMobileModelRelease({ androidArtifact: syntheticArtifact('android') });
assert.equal(missingIos.pass, false);
assert.ok(missingIos.issues.includes('ios_artifact_missing'));
const mismatched = syntheticArtifact('ios');
mismatched.inputs.corpus_sha256 = 'different';
assert.ok(evaluateMobileModelRelease({
  androidArtifact: syntheticArtifact('android'),
  iosArtifact: mismatched,
}).issues.includes('cross_platform_corpus_mismatch'));
const manualMetrics = syntheticArtifact('android');
manualMetrics.inputs.mobile_metrics_source = 'provided_file';
manualMetrics.candidate.provider = 'ollama';
const manualRejected = evaluateMobileModelRelease({
  androidArtifact: manualMetrics,
  iosArtifact: syntheticArtifact('ios'),
});
assert.ok(manualRejected.issues.includes('android_metrics_not_captured_from_device_bridge'));
assert.ok(manualRejected.issues.includes('android_provider_not_device_local'));

const args = parseArgs(process.argv.slice(2));
if (!args.android && !args.ios) {
  console.log('MOBILE MODEL RELEASE CONTRACT: GREEN (Android + iOS artifacts required)');
  process.exit(0);
}
assert.ok(args.android && args.ios, 'Both --android and --ios artifacts are required');
const result = evaluateMobileModelRelease({
  androidArtifact: JSON.parse(fs.readFileSync(args.android, 'utf8')),
  iosArtifact: JSON.parse(fs.readFileSync(args.ios, 'utf8')),
  expectedModel: args.model,
});
console.log(JSON.stringify(result, null, 2));
if (!result.pass) process.exitCode = 1;
