import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';

import {
  buildConfigPatch,
  listSourceChoices,
  readPromptForConfig,
  saveConfigPatch,
  suggestDownloadName
} from '../src/configUi.js';

function tempWorkspace() {
  return mkdtempSync(path.join(tmpdir(), 'notebooklm-config-ui-'));
}

test('listSourceChoices lists supported source files with Korean filenames', () => {
  const root = tempWorkspace();
  const sourcesDir = path.join(root, 'sources');
  mkdirSync(sourcesDir);

  writeFileSync(
    path.join(sourcesDir, '[디마불사_224회차] 코덱스 무엇을 어떻게 쓰면 좋을까_260522.pptx'),
    'pptx'
  );
  writeFileSync(path.join(sourcesDir, 'notes.pdf'), 'pdf');
  writeFileSync(path.join(sourcesDir, 'ignore.exe'), 'exe');

  assert.deepEqual(listSourceChoices(root), [
    {
      label: '[디마불사_224회차] 코덱스 무엇을 어떻게 쓰면 좋을까_260522.pptx',
      value: 'sources/[디마불사_224회차] 코덱스 무엇을 어떻게 쓰면 좋을까_260522.pptx'
    },
    {
      label: 'notes.pdf',
      value: 'sources/notes.pdf'
    }
  ]);
});

test('suggestDownloadName increments Korean episode number when present', () => {
  assert.equal(
    suggestDownloadName('[디마불사_224회차] 코덱스 무엇을 어떻게 쓰면 좋을까_260522.pptx'),
    '디마불사_225회차_새슬라이드.pptx'
  );
});

test('buildConfigPatch normalizes source and output filenames', () => {
  assert.deepEqual(
    buildConfigPatch({
      sourceFile: 'sources/deck.pptx',
      downloadFileName: '새 슬라이드',
      prompt: 'Create a lecture deck.'
    }),
    {
      sourceFiles: ['sources/deck.pptx'],
      downloadFileName: '새 슬라이드.pptx',
      prompt: 'Create a lecture deck.',
      promptFile: undefined
    }
  );
});

test('buildConfigPatch rejects empty prompts', () => {
  assert.throws(
    () =>
      buildConfigPatch({
        sourceFile: 'sources/deck.pptx',
        downloadFileName: 'deck.pptx',
        prompt: '   '
      }),
    /Prompt is required/
  );
});

test('readPromptForConfig reads inline prompt first', () => {
  const root = tempWorkspace();
  const configPath = path.join(root, 'config.local.json');

  writeFileSync(
    configPath,
    JSON.stringify({
      prompt: 'Inline prompt',
      promptFile: 'prompt.example.txt'
    })
  );
  writeFileSync(path.join(root, 'prompt.example.txt'), 'Prompt from file');

  assert.equal(readPromptForConfig(configPath), 'Inline prompt');
});

test('readPromptForConfig accepts JSON files with a UTF-8 BOM', () => {
  const root = tempWorkspace();
  const configPath = path.join(root, 'config.local.json');

  writeFileSync(configPath, '\uFEFF{"prompt":"Prompt with BOM"}');

  assert.equal(readPromptForConfig(configPath), 'Prompt with BOM');
});

test('readPromptForConfig falls back to promptFile relative to config', () => {
  const root = tempWorkspace();
  const configPath = path.join(root, 'config.local.json');

  writeFileSync(
    configPath,
    JSON.stringify({
      promptFile: 'prompt.example.txt'
    })
  );
  writeFileSync(path.join(root, 'prompt.example.txt'), 'Prompt from file');

  assert.equal(readPromptForConfig(configPath), 'Prompt from file');
});

test('saveConfigPatch preserves existing config fields while updating source, output, and prompt', () => {
  const root = tempWorkspace();
  const configPath = path.join(root, 'config.local.json');

  writeFileSync(
    configPath,
    JSON.stringify(
      {
        notebookUrl: 'https://notebooklm.google.com/notebook/abc',
        sourceFiles: ['sources/old.pdf'],
        promptFile: 'prompt.example.txt',
        downloadFileName: 'old.pptx',
        headless: false
      },
      null,
      2
    )
  );

  saveConfigPatch(configPath, {
    sourceFile: 'sources/new.pptx',
    downloadFileName: 'new-deck',
    prompt: 'Make a sharper slide deck.'
  });

  const saved = JSON.parse(readFileSync(configPath, 'utf8'));

  assert.equal(saved.notebookUrl, 'https://notebooklm.google.com/notebook/abc');
  assert.deepEqual(saved.sourceFiles, ['sources/new.pptx']);
  assert.equal(saved.prompt, 'Make a sharper slide deck.');
  assert.equal(Object.hasOwn(saved, 'promptFile'), false);
  assert.equal(saved.downloadFileName, 'new-deck.pptx');
  assert.equal(saved.headless, false);
});
