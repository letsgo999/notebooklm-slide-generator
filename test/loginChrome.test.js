import assert from 'node:assert/strict';
import test from 'node:test';

import { buildLoginChromeLaunch } from '../src/loginChrome.js';

test('buildLoginChromeLaunch uses the automation browser profile with CDP but without automation flags', () => {
  const launch = buildLoginChromeLaunch(
    {
      browserProfileDir: '.browser-profile',
      notebookUrl: 'https://notebooklm.google.com/',
      browser: { remoteDebuggingPort: 9333 }
    },
    'D:\\codex\\notebooklm-slide-generator',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
  );

  assert.equal(
    launch.browserProfileDir,
    'D:\\codex\\notebooklm-slide-generator\\.browser-profile'
  );
  assert.deepEqual(launch.args, [
    '--user-data-dir=D:\\codex\\notebooklm-slide-generator\\.browser-profile',
    '--remote-debugging-port=9333',
    '--remote-allow-origins=*',
    '--new-window',
    'https://notebooklm.google.com/'
  ]);
  assert.equal(launch.args.some((arg) => arg.includes('no-sandbox')), false);
  assert.equal(launch.cdpEndpoint, 'http://127.0.0.1:9333');
});
