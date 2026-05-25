import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { loadConfig } from '../src/config.js';

function tempWorkspace() {
  return mkdtempSync(path.join(tmpdir(), 'notebooklm-config-'));
}

test('loadConfig applies defaults and resolves paths from the config file directory', () => {
  const root = tempWorkspace();
  const sourcesDir = path.join(root, 'sources');
  mkdirSync(sourcesDir);

  const sourcePath = path.join(sourcesDir, 'lecture.md');
  const promptPath = path.join(root, 'prompt.txt');
  const configPath = path.join(root, 'config.json');

  writeFileSync(sourcePath, '# Lecture\n');
  writeFileSync(promptPath, 'Create a concise executive slide deck.');
  writeFileSync(
    configPath,
    JSON.stringify({
      notebookUrl: 'https://notebooklm.google.com/notebook/test',
      sourceFiles: ['sources/lecture.md'],
      promptFile: 'prompt.txt',
      downloadFileName: 'lecture-output.pptx'
    })
  );

  const config = loadConfig(configPath);

  assert.equal(config.configPath, configPath);
  assert.equal(config.baseDir, root);
  assert.deepEqual(config.sourceFiles, [sourcePath]);
  assert.equal(config.prompt, 'Create a concise executive slide deck.');
  assert.equal(config.outputDir, path.join(root, 'outputs'));
  assert.equal(config.downloadFileName, 'lecture-output.pptx');
  assert.equal(config.browserProfileDir, path.join(root, '.browser-profile'));
  assert.equal(config.logsDir, path.join(root, 'logs'));
  assert.equal(config.headless, false);
  assert.equal(config.timeouts.sourceReadyMs, 600000);
  assert.equal(config.timeouts.deckReadyMs, 1800000);
  assert.equal(config.timeouts.loginPauseMs, 300000);
});

test('loadConfig accepts an inline prompt instead of a prompt file', () => {
  const root = tempWorkspace();
  const sourcePath = path.join(root, 'lecture.txt');
  const configPath = path.join(root, 'config.json');

  writeFileSync(sourcePath, 'raw lecture notes');
  writeFileSync(
    configPath,
    JSON.stringify({
      sourceFiles: ['lecture.txt'],
      prompt: 'Make slides for a two-hour seminar.'
    })
  );

  const config = loadConfig(configPath);

  assert.equal(config.prompt, 'Make slides for a two-hour seminar.');
  assert.deepEqual(config.sourceFiles, [sourcePath]);
});

test('loadConfig accepts JSON files with a UTF-8 BOM', () => {
  const root = tempWorkspace();
  const sourcePath = path.join(root, 'lecture.txt');
  const configPath = path.join(root, 'config.json');

  writeFileSync(sourcePath, 'lecture text');
  writeFileSync(
    configPath,
    `\uFEFF${JSON.stringify({
      sourceFiles: ['lecture.txt'],
      prompt: 'Create slides.'
    })}`
  );

  const config = loadConfig(configPath);

  assert.equal(config.prompt, 'Create slides.');
});

test('loadConfig rejects missing source files with an actionable message', () => {
  const root = tempWorkspace();
  const configPath = path.join(root, 'config.json');

  writeFileSync(
    configPath,
    JSON.stringify({
      sourceFiles: ['sources/missing.pdf'],
      prompt: 'Create the deck.'
    })
  );

  assert.throws(
    () => loadConfig(configPath),
    /Source file does not exist: .*sources.*missing\.pdf/
  );
});

test('loadConfig rejects missing prompt input', () => {
  const root = tempWorkspace();
  const sourcePath = path.join(root, 'lecture.txt');
  const configPath = path.join(root, 'config.json');

  writeFileSync(sourcePath, 'lecture text');
  writeFileSync(configPath, JSON.stringify({ sourceFiles: ['lecture.txt'] }));

  assert.throws(
    () => loadConfig(configPath),
    /Provide either "prompt" or "promptFile"/
  );
});
