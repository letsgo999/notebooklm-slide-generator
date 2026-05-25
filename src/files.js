import { existsSync, mkdirSync, statSync } from 'node:fs';
import path from 'node:path';

export function ensureDir(dirPath) {
  mkdirSync(dirPath, { recursive: true });
}

export function isCompletePptxDownload(filePath) {
  const lower = filePath.toLowerCase();
  if (!lower.endsWith('.pptx')) {
    return false;
  }

  if (lower.endsWith('.crdownload') || lower.endsWith('.tmp')) {
    return false;
  }

  if (!existsSync(filePath)) {
    return false;
  }

  return statSync(filePath).isFile() && statSync(filePath).size > 0;
}

export function resolveOutputPath(config) {
  return path.join(config.outputDir, config.downloadFileName);
}
