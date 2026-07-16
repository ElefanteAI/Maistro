#!/usr/bin/env node

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const projectDir = path.resolve('mobile/android-bridge');
const firstDirectory = candidates => candidates.find(candidate => candidate && fs.existsSync(candidate));

const javaHome = firstDirectory([
  process.env.JAVA_HOME,
  '/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home',
  '/usr/local/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home',
]);
if (!javaHome) {
  throw new Error('JDK 21 is required. Set JAVA_HOME to a JDK 21 installation.');
}

const androidHome = firstDirectory([
  process.env.ANDROID_HOME,
  process.env.ANDROID_SDK_ROOT,
  '/opt/homebrew/share/android-commandlinetools',
  path.join(os.homedir(), 'Library/Android/sdk'),
]);
if (!androidHome) {
  throw new Error('Android SDK is required. Set ANDROID_HOME and install platform 37.0 plus build-tools 36.0.0 or newer.');
}

const wrapper = process.platform === 'win32' ? 'gradlew.bat' : './gradlew';
const result = spawnSync(wrapper, ['testDebugUnitTest', 'lintDebug', 'assembleDebug', 'assembleRelease'], {
  cwd: projectDir,
  env: {
    ...process.env,
    JAVA_HOME: javaHome,
    ANDROID_HOME: androidHome,
  },
  stdio: 'inherit',
  shell: process.platform === 'win32',
});
if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status ?? 1);
