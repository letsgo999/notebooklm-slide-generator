import assert from 'node:assert/strict';
import test from 'node:test';

import { parseArgs, requiresValidatedConfig } from '../src/args.js';

test('parseArgs parses command and config path', () => {
  assert.deepEqual(
    parseArgs(['run', '--config', 'config.local.json']),
    {
      command: 'run',
      configPath: 'config.local.json',
      help: false,
      port: undefined,
      open: false
    }
  );
});

test('parseArgs defaults to help for --help', () => {
  assert.deepEqual(
    parseArgs(['--help']),
    {
      command: 'help',
      configPath: undefined,
      help: true,
      port: undefined,
      open: false
    }
  );
});

test('parseArgs rejects unknown commands', () => {
  assert.throws(
    () => parseArgs(['delete', '--config', 'config.local.json']),
    /Unknown command: delete/
  );
});

test('parseArgs parses ui port', () => {
  assert.deepEqual(
    parseArgs(['ui', '--config', 'config.local.json', '--port', '3999']),
    {
      command: 'ui',
      configPath: 'config.local.json',
      help: false,
      port: 3999,
      open: false
    }
  );
});

test('parseArgs parses ui open flag', () => {
  assert.deepEqual(
    parseArgs(['ui', '--config', 'config.local.json', '--open']),
    {
      command: 'ui',
      configPath: 'config.local.json',
      help: false,
      port: undefined,
      open: true
    }
  );
});

test('parseArgs requires --config for run and check', () => {
  assert.throws(
    () => parseArgs(['check']),
    /Missing --config/
  );
});

test('requiresValidatedConfig skips strict config validation for ui', () => {
  assert.equal(requiresValidatedConfig('check'), true);
  assert.equal(requiresValidatedConfig('run'), true);
  assert.equal(requiresValidatedConfig('ui'), false);
});
