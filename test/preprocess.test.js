import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { prepareSourcesForNotebookLm } from '../src/preprocess.js';

function tempWorkspace() {
  return mkdtempSync(path.join(tmpdir(), 'notebooklm-preprocess-'));
}

test('prepareSourcesForNotebookLm converts Korean-named pptx files to staged PDFs', async () => {
  const root = tempWorkspace();
  const sourceDir = path.join(root, 'sources');
  const preparedSourcesDir = path.join(root, 'prepared-sources');
  mkdirSync(sourceDir);

  const pptxPath = path.join(
    sourceDir,
    '[디마불사_224회차] 코덱스 무엇을 어떻게 쓰면 좋을까_260522.pptx'
  );
  writeFileSync(pptxPath, 'fake pptx bytes');

  const config = {
    sourceFiles: [pptxPath],
    preparedSourcesDir,
    pptxConversion: { enabled: true, method: 'auto' }
  };

  const prepared = await prepareSourcesForNotebookLm(config, {
    convertPptxToPdf: async ({ inputPath, outputPath }) => {
      assert.equal(inputPath, pptxPath);
      writeFileSync(outputPath, 'fake pdf bytes');
      return outputPath;
    }
  });

  assert.deepEqual(prepared.converted, [
    {
      inputPath: pptxPath,
      outputPath: path.join(
        preparedSourcesDir,
        '[디마불사_224회차] 코덱스 무엇을 어떻게 쓰면 좋을까_260522.pdf'
      )
    }
  ]);
  assert.deepEqual(prepared.sourceFiles, [
    path.join(
      preparedSourcesDir,
      '[디마불사_224회차] 코덱스 무엇을 어떻게 쓰면 좋을까_260522.pdf'
    )
  ]);
  assert.equal(existsSync(prepared.sourceFiles[0]), true);
});

test('prepareSourcesForNotebookLm leaves non-pptx sources unchanged', async () => {
  const root = tempWorkspace();
  const pdfPath = path.join(root, 'already.pdf');
  writeFileSync(pdfPath, 'pdf bytes');

  const prepared = await prepareSourcesForNotebookLm({
    sourceFiles: [pdfPath],
    preparedSourcesDir: path.join(root, 'prepared-sources'),
    pptxConversion: { enabled: true, method: 'auto' }
  });

  assert.deepEqual(prepared.sourceFiles, [pdfPath]);
  assert.deepEqual(prepared.converted, []);
});

test('prepareSourcesForNotebookLm rejects pptx files when conversion is disabled', async () => {
  const root = tempWorkspace();
  const pptxPath = path.join(root, 'lecture.pptx');
  writeFileSync(pptxPath, 'fake pptx bytes');

  await assert.rejects(
    () =>
      prepareSourcesForNotebookLm({
        sourceFiles: [pptxPath],
        preparedSourcesDir: path.join(root, 'prepared-sources'),
        pptxConversion: { enabled: false, method: 'auto' }
      }),
    /PPTX source requires conversion/
  );
});
