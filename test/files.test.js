import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';

import {
  ensureDir,
  isCompletePptxDownload,
  resolveOutputPath
} from '../src/files.js';

function tempWorkspace() {
  return mkdtempSync(path.join(tmpdir(), 'notebooklm-files-'));
}

test('ensureDir creates nested directories and is idempotent', () => {
  const root = tempWorkspace();
  const target = path.join(root, 'a', 'b', 'c');

  ensureDir(target);
  ensureDir(target);

  assert.equal(existsSync(target), true);
  assert.equal(statSync(target).isDirectory(), true);
});

test('isCompletePptxDownload accepts non-empty pptx files only', () => {
  const root = tempWorkspace();
  const pptx = path.join(root, 'deck.pptx');
  const empty = path.join(root, 'empty.pptx');
  const partial = path.join(root, 'deck.pptx.crdownload');
  const pdf = path.join(root, 'deck.pdf');

  writeFileSync(pptx, 'pptx bytes');
  writeFileSync(empty, '');
  writeFileSync(partial, 'partial bytes');
  writeFileSync(pdf, 'pdf bytes');

  assert.equal(isCompletePptxDownload(pptx), true);
  assert.equal(isCompletePptxDownload(empty), false);
  assert.equal(isCompletePptxDownload(partial), false);
  assert.equal(isCompletePptxDownload(pdf), false);
});

test('resolveOutputPath joins outputDir and downloadFileName', () => {
  const root = tempWorkspace();
  const outputPath = resolveOutputPath({
    outputDir: path.join(root, 'outputs'),
    downloadFileName: 'final-deck.pptx'
  });

  assert.equal(outputPath, path.join(root, 'outputs', 'final-deck.pptx'));
});
