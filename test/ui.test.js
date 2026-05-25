import assert from 'node:assert/strict';
import test from 'node:test';

import { labelPattern } from '../src/notebooklm/ui.js';

test('labelPattern matches any provided UI label case-insensitively', () => {
  const pattern = labelPattern(['Add source', 'Upload source', '소스 추가']);

  assert.equal(pattern.test('add source'), true);
  assert.equal(pattern.test('UPLOAD SOURCE'), true);
  assert.equal(pattern.test('소스 추가'), true);
  assert.equal(pattern.test('Download'), false);
});

test('labelPattern escapes special regex characters', () => {
  const pattern = labelPattern(['PowerPoint (.pptx)']);

  assert.equal(pattern.test('Download PowerPoint (.pptx)'), true);
  assert.equal(pattern.test('PowerPoint xPPTX'), false);
});
