import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildLaunchOptions,
  resolveCdpEndpoint,
  shouldConnectOverCdp
} from '../src/notebooklm/playwrightRunner.js';

test('buildLaunchOptions enables Chromium sandbox to avoid Google login rejection banner', () => {
  const options = buildLaunchOptions(
    { headless: false },
    'D:\\codex\\notebooklm-slide-generator\\downloads'
  );

  assert.equal(options.channel, 'chrome');
  assert.equal(options.chromiumSandbox, true);
  assert.equal(options.headless, false);
  assert.equal(options.acceptDownloads, true);
});

test('resolveCdpEndpoint defaults to local Chrome remote debugging port', () => {
  assert.equal(
    resolveCdpEndpoint({ browser: { remoteDebuggingPort: 9333 } }),
    'http://127.0.0.1:9333'
  );
});

test('shouldConnectOverCdp defaults to true for Google login compatibility', () => {
  assert.equal(shouldConnectOverCdp({}), true);
  assert.equal(shouldConnectOverCdp({ browser: { connectOverCdp: false } }), false);
});
