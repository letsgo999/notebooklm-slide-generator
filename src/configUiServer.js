import http from 'node:http';
import { spawn } from 'node:child_process';
import path from 'node:path';

import {
  listSourceChoices,
  readJsonFile,
  readPromptForConfig,
  saveConfigPatch,
  suggestDownloadName
} from './configUi.js';
import { openLoginChrome } from './loginChrome.js';
import { createRunJobManager } from './runJob.js';

export function startConfigUiServer(
  { configPath, port = 3173, open = false },
  logger = console
) {
  // Safety net: prevent orphan promise rejections from Playwright (or
  // anywhere else in the running automation) from killing the Node
  // process, which would also kill the UI server and force the user to
  // re-run start-ui.cmd. We log loudly but keep serving.
  process.on('unhandledRejection', (reason) => {
    const message = reason && reason.message ? reason.message : String(reason);
    logger.error(`[unhandledRejection caught — UI server kept alive] ${message}`);
  });
  process.on('uncaughtException', (error) => {
    logger.error(`[uncaughtException caught — UI server kept alive] ${error.message}`);
  });

  const resolvedConfigPath = path.resolve(configPath);
  const baseDir = path.dirname(resolvedConfigPath);
  const runJob = createRunJobManager({ configPath: resolvedConfigPath });

  const server = http.createServer(async (request, response) => {
    try {
      if (request.method === 'GET' && request.url === '/') {
        sendHtml(response, renderPage({ configPath: resolvedConfigPath, baseDir }));
        return;
      }

      if (request.method === 'GET' && request.url === '/api/state') {
        sendJson(response, buildState(resolvedConfigPath, baseDir));
        return;
      }

      if (request.method === 'GET' && request.url === '/api/run') {
        sendJson(response, { ok: true, job: runJob.getState() });
        return;
      }

      if (request.method === 'POST' && request.url === '/api/run') {
        sendJson(response, { ok: true, job: runJob.start() });
        return;
      }

      if (request.method === 'POST' && request.url === '/api/login-browser') {
        const result = openLoginChrome(resolvedConfigPath, logger);
        sendJson(response, { ok: true, ...result });
        return;
      }

      if (request.method === 'POST' && request.url === '/api/config') {
        const body = await readJsonBody(request);
        const saved = saveConfigPatch(resolvedConfigPath, body);
        sendJson(response, { ok: true, config: saved });
        return;
      }

      response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('Not found');
    } catch (error) {
      sendJson(response, { ok: false, error: error.message }, 400);
    }
  });

  server.on('error', (error) => {
    if (error.code === 'EADDRINUSE') {
      console.error(`\nERROR: Port ${port} is already in use.`);
      console.error(`Another Node process (likely a previous start-ui.cmd) is still holding it.`);
      console.error(`Fix: Open Task Manager and end ALL node.exe processes, then double-click start-ui.cmd again.`);
      console.error(`Or run: taskkill /F /IM node.exe`);
      process.exit(1);
    }
    console.error(`Server error: ${error.message}`);
    process.exit(1);
  });

  server.listen(port, '127.0.0.1', () => {
    const url = `http://127.0.0.1:${port}`;
    logger.log(`Config UI: ${url}`);
    logger.log(`Editing: ${resolvedConfigPath}`);
    if (open) {
      openBrowser(url);
    }
  });

  return server;
}

function openBrowser(url) {
  if (process.platform === 'win32') {
    spawn('cmd.exe', ['/c', 'start', '', url], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true
    }).unref();
    return;
  }

  const command = process.platform === 'darwin' ? 'open' : 'xdg-open';
  spawn(command, [url], {
    detached: true,
    stdio: 'ignore'
  }).unref();
}

function buildState(configPath, baseDir) {
  const config = readJsonFile(configPath);
  const sources = listSourceChoices(baseDir);
  const selectedSource = config.sourceFiles?.[0] ?? sources[0]?.value ?? '';

  return {
    baseDir,
    sources,
    selectedSource,
    downloadFileName:
      config.downloadFileName ??
      (selectedSource ? suggestDownloadName(selectedSource) : ''),
    suggestedDownloadFileName: selectedSource
      ? suggestDownloadName(selectedSource)
      : '',
    prompt: readPromptForConfig(configPath)
  };
}

function renderPage({ configPath, baseDir }) {
  return `<!doctype html>
<html lang="ko">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>NotebookLM Config</title>
  <style>
    :root {
      color-scheme: light;
      font-family: "Segoe UI", "Malgun Gothic", sans-serif;
      background: #f6f7f9;
      color: #1d232a;
    }
    body {
      margin: 0;
      min-height: 100vh;
      display: grid;
      place-items: start center;
      padding: 32px 18px;
    }
    main {
      width: min(820px, 100%);
      background: #ffffff;
      border: 1px solid #d7dce2;
      border-radius: 8px;
      padding: 24px;
      box-shadow: 0 12px 28px rgba(24, 32, 42, 0.08);
    }
    .topbar {
      display: flex;
      gap: 16px;
      justify-content: space-between;
      align-items: flex-start;
      margin-bottom: 18px;
    }
    h1 {
      font-size: 22px;
      line-height: 1.25;
      margin: 0 0 8px;
    }
    label {
      display: block;
      font-size: 13px;
      font-weight: 700;
      margin: 18px 0 8px;
    }
    select,
    input,
    textarea {
      box-sizing: border-box;
      width: 100%;
      border: 1px solid #aeb6c1;
      border-radius: 6px;
      padding: 9px 11px;
      font: inherit;
      background: #fff;
    }
    select,
    input {
      min-height: 44px;
    }
    textarea {
      min-height: 180px;
      resize: vertical;
      line-height: 1.45;
    }
    .row {
      display: flex;
      gap: 10px;
      align-items: center;
      margin-top: 20px;
      flex-wrap: wrap;
    }
    button {
      min-height: 42px;
      border: 1px solid #1b5fcc;
      border-radius: 6px;
      padding: 0 16px;
      font: inherit;
      font-weight: 700;
      color: #fff;
      background: #1b5fcc;
      cursor: pointer;
    }
    button.secondary {
      color: #1b5fcc;
      background: #fff;
    }
    button.start {
      border-color: #0f766e;
      background: #0f766e;
      white-space: nowrap;
    }
    button:disabled {
      cursor: wait;
      opacity: 0.68;
    }
    code {
      display: block;
      word-break: break-all;
      font-size: 12px;
      color: #4a5563;
      margin-top: 4px;
    }
    #status {
      min-height: 24px;
      margin-top: 16px;
      font-size: 14px;
      font-weight: 700;
    }
    .run-panel {
      margin-top: 18px;
      border: 1px solid #d7dce2;
      border-radius: 6px;
      background: #fbfcfd;
      padding: 12px;
    }
    #runLog {
      max-height: 190px;
      overflow: auto;
      white-space: pre-wrap;
      font-family: Consolas, "Courier New", monospace;
      font-size: 12px;
      color: #2d3640;
      margin-top: 8px;
    }
    .ok { color: #116329; }
    .error { color: #b42318; }
  </style>
</head>
<body>
  <main>
    <div class="topbar">
      <div>
        <h1>NotebookLM slide automation</h1>
        <code>Workspace: ${escapeHtml(baseDir)}</code>
        <code>Config: ${escapeHtml(configPath)}</code>
      </div>
      <button id="runButton" type="button" class="start">Start automation</button>
    </div>

    <label for="sourceFile">Source file</label>
    <select id="sourceFile"></select>

    <label for="downloadFileName">Output PPTX filename</label>
    <input id="downloadFileName" autocomplete="off" spellcheck="false">

    <label for="prompt">Slide Deck prompt</label>
    <textarea id="prompt" spellcheck="false"></textarea>

    <div class="row">
      <button id="saveButton" type="button">Save config</button>
      <button id="suggestButton" type="button" class="secondary">Suggest filename</button>
      <button id="loginButton" type="button" class="secondary">Open login Chrome</button>
    </div>

    <div id="status"></div>
    <div class="run-panel">
      <strong id="runStatus">idle</strong>
      <div id="runLog"></div>
    </div>
  </main>

  <script>
    const sourceFile = document.querySelector('#sourceFile');
    const downloadFileName = document.querySelector('#downloadFileName');
    const prompt = document.querySelector('#prompt');
    const status = document.querySelector('#status');
    const runButton = document.querySelector('#runButton');
    const loginButton = document.querySelector('#loginButton');
    const runStatus = document.querySelector('#runStatus');
    const runLog = document.querySelector('#runLog');
    let state = null;
    let runPoll = null;

    async function loadState() {
      const response = await fetch('/api/state');
      state = await response.json();
      sourceFile.innerHTML = '';
      for (const source of state.sources) {
        const option = document.createElement('option');
        option.value = source.value;
        option.textContent = source.label;
        sourceFile.append(option);
      }
      sourceFile.value = state.selectedSource;
      downloadFileName.value = state.downloadFileName || state.suggestedDownloadFileName;
      prompt.value = state.prompt || '';
      if (state.sources.length === 0) {
        show('Put a supported file into the sources folder first.', false);
      }
    }

    sourceFile.addEventListener('change', () => {
      const label = sourceFile.selectedOptions[0]?.textContent || sourceFile.value;
      downloadFileName.value = suggestName(label);
    });

    document.querySelector('#suggestButton').addEventListener('click', () => {
      const label = sourceFile.selectedOptions[0]?.textContent || sourceFile.value;
      downloadFileName.value = suggestName(label);
    });

    document.querySelector('#saveButton').addEventListener('click', async () => {
      await saveConfig();
    });

    runButton.addEventListener('click', async () => {
      const saved = await saveConfig();
      if (!saved) {
        return;
      }

      const response = await fetch('/api/run', { method: 'POST' });
      const result = await response.json();
      show(result.ok ? 'Automation started. Use the Chrome window for Google login if asked.' : result.error, result.ok);
      renderRunState(result.job);
      startPollingRunState();
    });

    loginButton.addEventListener('click', async () => {
      const response = await fetch('/api/login-browser', { method: 'POST' });
      const result = await response.json();
      show(
        result.ok
          ? 'Normal Chrome opened. Log in there, keep that Chrome window open, then click Start automation.'
          : result.error,
        result.ok
      );
    });

    async function saveConfig() {
      const response = await fetch('/api/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceFile: sourceFile.value,
          downloadFileName: downloadFileName.value,
          prompt: prompt.value
        })
      });
      const result = await response.json();
      show(result.ok ? 'config.local.json saved' : result.error, result.ok);
      return result.ok;
    }

    async function refreshRunState() {
      const response = await fetch('/api/run');
      const result = await response.json();
      renderRunState(result.job);
      if (result.job.status !== 'running' && runPoll) {
        clearInterval(runPoll);
        runPoll = null;
      }
    }

    function startPollingRunState() {
      if (runPoll) {
        clearInterval(runPoll);
      }
      runPoll = setInterval(refreshRunState, 2000);
    }

    function renderRunState(job) {
      runStatus.textContent = job.status + (job.outputPath ? ' - ' + job.outputPath : '');
      runButton.disabled = job.status === 'running';
      runLog.textContent = (job.messages || []).join('\\n');
      if (job.error) {
        runLog.textContent += '\\n' + job.error;
      }
    }

    function suggestName(fileName) {
      const match = fileName.match(/디마불사[_\\s-]*(\\d+)회차/);
      if (match) {
        return '디마불사_' + (Number(match[1]) + 1) + '회차_새슬라이드.pptx';
      }
      return fileName.replace(/\\.[^.]+$/, '') + '_새슬라이드.pptx';
    }

    function show(message, ok) {
      status.textContent = message;
      status.className = ok ? 'ok' : 'error';
    }

    loadState().catch((error) => show(error.message, false));
    refreshRunState().catch((error) => show(error.message, false));
  </script>
</body>
</html>`;
}

function sendHtml(response, html) {
  response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  response.end(html);
}

function sendJson(response, value, statusCode = 200) {
  response.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8'
  });
  response.end(JSON.stringify(value));
}

async function readJsonBody(request) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    request.on('data', (chunk) => chunks.push(chunk));
    request.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf-8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch (error) {
        reject(error);
      }
    });
    request.on('error', reject);
  });
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
