import { existsSync, mkdirSync } from 'node:fs';
import { spawn } from 'node:child_process';
import path from 'node:path';

import { readJsonFile } from './configUi.js';

export function openLoginChrome(configPathInput, logger = console) {
  const configPath = path.resolve(configPathInput);
  const baseDir = path.dirname(configPath);
  const raw = readJsonFile(configPath);
  const chromePath = findChrome();

  if (!chromePath) {
    throw new Error('Chrome executable was not found.');
  }

  const launch = buildLoginChromeLaunch(raw, baseDir, chromePath);
  const { browserProfileDir, url, args } = launch;

  mkdirSync(browserProfileDir, { recursive: true });
  logger.log(`Opening normal Chrome for login: ${browserProfileDir}`);

  spawn(chromePath, args, {
    detached: true,
    stdio: 'ignore',
    windowsHide: false
  }).unref();

  return { browserProfileDir, url };
}

export function buildLoginChromeLaunch(raw, baseDir, chromePath) {
  const browserProfileDir = path.resolve(
    baseDir,
    raw.browserProfileDir ?? '.browser-profile'
  );
  const url = raw.notebookUrl ?? 'https://notebooklm.google.com/';
  const remoteDebuggingPort = raw.browser?.remoteDebuggingPort ?? 9222;

  return {
    chromePath,
    browserProfileDir,
    url,
    cdpEndpoint: `http://127.0.0.1:${remoteDebuggingPort}`,
    args: [
      `--user-data-dir=${browserProfileDir}`,
      `--remote-debugging-port=${remoteDebuggingPort}`,
      '--remote-allow-origins=*',
      '--new-window',
      url
    ]
  };
}

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  ].filter(Boolean);

  return candidates.find((candidate) => existsSync(candidate));
}
