import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const SUPPORTED_SOURCE_EXTENSIONS = new Set([
  '.pdf',
  '.pptx',
  '.ppt',
  '.docx',
  '.doc',
  '.txt',
  '.md',
  '.mp3',
  '.wav'
]);

export function listSourceChoices(baseDir) {
  const sourcesDir = path.join(baseDir, 'sources');
  if (!existsSync(sourcesDir)) {
    return [];
  }

  return readdirSync(sourcesDir, { withFileTypes: true })
    .filter((entry) => entry.isFile())
    .filter((entry) =>
      SUPPORTED_SOURCE_EXTENSIONS.has(path.extname(entry.name).toLowerCase())
    )
    .map((entry) => ({
      label: entry.name,
      value: `sources/${entry.name}`
    }))
    .sort((a, b) => a.label.localeCompare(b.label, 'ko'));
}

export function suggestDownloadName(sourceFileName) {
  const baseName = path.basename(sourceFileName, path.extname(sourceFileName));
  const episodeMatch = baseName.match(/디마불사[_\s-]*(\d+)회차/);

  if (episodeMatch) {
    const nextEpisode = Number.parseInt(episodeMatch[1], 10) + 1;
    return `디마불사_${nextEpisode}회차_새슬라이드.pptx`;
  }

  return `${baseName}_새슬라이드.pptx`;
}

export function buildConfigPatch({ sourceFile, downloadFileName, prompt }) {
  if (!sourceFile || sourceFile.trim().length === 0) {
    throw new Error('Source file is required.');
  }

  if (!downloadFileName || downloadFileName.trim().length === 0) {
    throw new Error('Download file name is required.');
  }

  if (!prompt || prompt.trim().length === 0) {
    throw new Error('Prompt is required.');
  }

  return {
    sourceFiles: [sourceFile.trim()],
    downloadFileName: normalizePptxName(downloadFileName),
    prompt: prompt.trim(),
    promptFile: undefined
  };
}

export function saveConfigPatch(configPath, form) {
  const current = readJsonFile(configPath);
  const patch = buildConfigPatch(form);
  const next = {
    ...current,
    ...patch
  };
  delete next.promptFile;

  writeFileSync(configPath, `${JSON.stringify(next, null, 2)}\n`, 'utf8');
  return next;
}

export function readPromptForConfig(configPath) {
  const config = readJsonFile(configPath);
  if (typeof config.prompt === 'string' && config.prompt.trim().length > 0) {
    return config.prompt;
  }

  if (
    typeof config.promptFile === 'string' &&
    config.promptFile.trim().length > 0
  ) {
    const promptPath = path.resolve(path.dirname(configPath), config.promptFile);
    if (existsSync(promptPath)) {
      return readFileSync(promptPath, 'utf8').trim();
    }
  }

  return '';
}

export function readJsonFile(filePath) {
  return JSON.parse(stripBom(readFileSync(filePath, 'utf8')));
}

function stripBom(value) {
  return value.charCodeAt(0) === 0xfeff ? value.slice(1) : value;
}

function normalizePptxName(fileName) {
  const trimmed = fileName.trim();
  return /\.pptx$/i.test(trimmed) ? trimmed : `${trimmed}.pptx`;
}
