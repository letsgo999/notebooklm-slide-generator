import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const DEFAULT_TIMEOUTS = {
  sourceReadyMs: 10 * 60 * 1000,
  deckReadyMs: 30 * 60 * 1000,
  loginPauseMs: 5 * 60 * 1000
};

export function loadConfig(configPathInput) {
  if (!configPathInput) {
    throw new Error('Missing config path. Use --config config.local.json.');
  }

  const configPath = path.resolve(configPathInput);
  if (!existsSync(configPath)) {
    throw new Error(`Config file does not exist: ${configPath}`);
  }

  const baseDir = path.dirname(configPath);
  const raw = readJson(configPath);

  if (!Array.isArray(raw.sourceFiles) || raw.sourceFiles.length === 0) {
    throw new Error('Config must include a non-empty "sourceFiles" array.');
  }

  const sourceFiles = raw.sourceFiles.map((filePath) =>
    resolveFromBase(baseDir, filePath)
  );

  for (const sourceFile of sourceFiles) {
    if (!existsSync(sourceFile)) {
      throw new Error(`Source file does not exist: ${sourceFile}`);
    }
  }

  const prompt = resolvePrompt(raw, baseDir);
  const outputDir = resolveFromBase(baseDir, raw.outputDir ?? 'outputs');
  const browserProfileDir = resolveFromBase(
    baseDir,
    raw.browserProfileDir ?? '.browser-profile'
  );
  const logsDir = resolveFromBase(baseDir, raw.logsDir ?? 'logs');
  const preparedSourcesDir = resolveFromBase(
    baseDir,
    raw.preparedSourcesDir ?? 'prepared-sources'
  );

  return {
    configPath,
    baseDir,
    notebookUrl: raw.notebookUrl ?? 'https://notebooklm.google.com/',
    sourceFiles,
    prompt,
    outputDir,
    preparedSourcesDir,
    downloadFileName: raw.downloadFileName ?? 'notebooklm-slide-deck.pptx',
    browserProfileDir,
    logsDir,
    headless: raw.headless ?? false,
    timeouts: {
      ...DEFAULT_TIMEOUTS,
      ...(raw.timeouts ?? {})
    },
    pptxConversion: {
      enabled: raw.pptxConversion?.enabled ?? true,
      method: raw.pptxConversion?.method ?? 'auto'
    },
    ui: raw.ui ?? {}
    ,
    browser: {
      chromiumSandbox: raw.browser?.chromiumSandbox ?? true,
      connectOverCdp: raw.browser?.connectOverCdp ?? true,
      remoteDebuggingPort: raw.browser?.remoteDebuggingPort ?? 9222,
      cdpEndpoint: raw.browser?.cdpEndpoint
    }
  };
}

function readJson(configPath) {
  try {
    return JSON.parse(stripBom(readFileSync(configPath, 'utf8')));
  } catch (error) {
    throw new Error(`Failed to parse config JSON: ${configPath}: ${error.message}`);
  }
}

function stripBom(value) {
  return value.charCodeAt(0) === 0xfeff ? value.slice(1) : value;
}

function resolvePrompt(raw, baseDir) {
  if (typeof raw.prompt === 'string' && raw.prompt.trim().length > 0) {
    return raw.prompt;
  }

  if (typeof raw.promptFile === 'string' && raw.promptFile.trim().length > 0) {
    const promptPath = resolveFromBase(baseDir, raw.promptFile);
    if (!existsSync(promptPath)) {
      throw new Error(`Prompt file does not exist: ${promptPath}`);
    }
    const prompt = readFileSync(promptPath, 'utf8').trim();
    if (prompt.length === 0) {
      throw new Error(`Prompt file is empty: ${promptPath}`);
    }
    return prompt;
  }

  throw new Error('Provide either "prompt" or "promptFile" in the config.');
}

function resolveFromBase(baseDir, inputPath) {
  if (typeof inputPath !== 'string' || inputPath.trim().length === 0) {
    throw new Error('Path values must be non-empty strings.');
  }

  return path.isAbsolute(inputPath)
    ? path.normalize(inputPath)
    : path.resolve(baseDir, inputPath);
}
