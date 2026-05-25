import assert from 'node:assert/strict';
import test from 'node:test';

import { createRunJobManager } from '../src/runJob.js';

test('run job manager runs config, preprocessing, and automation in order', async () => {
  const calls = [];
  const manager = createRunJobManager({
    configPath: 'config.local.json',
    loadConfigFn: (configPath) => {
      calls.push(['loadConfig', configPath]);
      return {
        sourceFiles: ['sources/deck.pptx'],
        outputDir: 'outputs',
        downloadFileName: 'deck.pptx'
      };
    },
    prepareSourcesFn: async (config) => {
      calls.push(['prepareSources', config.sourceFiles]);
      return {
        sourceFiles: ['prepared-sources/deck.pdf'],
        converted: [
          {
            inputPath: 'sources/deck.pptx',
            outputPath: 'prepared-sources/deck.pdf'
          }
        ]
      };
    },
    runAutomationFn: async (config, logger) => {
      calls.push(['runAutomation', config.sourceFiles]);
      logger.log('automation log line');
      return 'outputs/deck.pptx';
    }
  });

  const started = manager.start();
  assert.equal(started.status, 'running');

  await manager.waitForIdle();
  const state = manager.getState();

  assert.equal(state.status, 'completed');
  assert.equal(state.outputPath, 'outputs/deck.pptx');
  assert.match(state.messages.join('\n'), /Converted PPTX to PDF/);
  assert.match(state.messages.join('\n'), /automation log line/);
  assert.deepEqual(calls, [
    ['loadConfig', 'config.local.json'],
    ['prepareSources', ['sources/deck.pptx']],
    ['runAutomation', ['prepared-sources/deck.pdf']]
  ]);
});

test('run job manager rejects concurrent starts', async () => {
  let finish;
  const manager = createRunJobManager({
    configPath: 'config.local.json',
    loadConfigFn: () => ({}),
    prepareSourcesFn: async () => ({ sourceFiles: [], converted: [] }),
    runAutomationFn: () =>
      new Promise((resolve) => {
        finish = () => resolve('outputs/deck.pptx');
      })
  });

  manager.start();

  assert.throws(() => manager.start(), /Automation is already running/);

  await new Promise((resolve) => setImmediate(resolve));
  finish();
  await manager.waitForIdle();
});

test('run job manager records failures', async () => {
  const manager = createRunJobManager({
    configPath: 'config.local.json',
    loadConfigFn: () => {
      throw new Error('missing source');
    }
  });

  manager.start();
  await manager.waitForIdle();

  const state = manager.getState();
  assert.equal(state.status, 'failed');
  assert.match(state.error, /missing source/);
});
