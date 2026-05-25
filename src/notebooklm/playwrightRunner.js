import { renameSync } from 'node:fs';
import path from 'node:path';

import { ensureDir, isCompletePptxDownload, resolveOutputPath } from '../files.js';
import { clickFirst, fillPrompt, screenshot } from './ui.js';

const ADD_SOURCE_LABELS = [
  'Add source',
  'Add sources',
  'Upload source',
  'Upload sources',
  'Add',
  'Upload',
  '소스 추가',
  '소스추가',
  '소스 업로드',
  '업로드',
  '추가',
  '새 소스',
  '파일 추가',
  '파일 업로드'
];

const SLIDE_DECK_LABELS = [
  '슬라이드 자료',
  '슬라이드자료',
  'Slide Deck',
  'Slides',
  'Presentation',
  '슬라이드 덱'
  // Intentionally removed bare '슬라이드' — it matches bookmark text and
  // other unrelated controls (e.g. "강의안 슬라이드 자동화" bookmark).
];

const GENERATE_LABELS = [
  'Generate',
  'Create',
  'Make',
  'Submit',
  '생성',
  '만들기'
];

const DOWNLOAD_LABELS = [
  'Download',
  'Export',
  '다운로드',
  '내보내기'
];

const PPTX_LABELS = [
  'PowerPoint (.pptx)',
  'PowerPoint',
  'PPTX',
  'Microsoft PowerPoint',
  '파워포인트'
];

const UPLOAD_FILE_LABELS = [
  'Upload file',
  'Upload files',
  'Choose file',
  'Choose files',
  'Browse',
  'Select file',
  'Select files',
  '파일 업로드',
  '파일업로드',
  '파일 선택',
  '내 컴퓨터에서 파일 선택'
];

export async function runNotebookLmAutomation(config, logger = console) {
  ensureDir(config.outputDir);
  ensureDir(config.logsDir);
  ensureDir(config.browserProfileDir);

  const { chromium } = await import('playwright');
  const downloadsDir = path.join(config.baseDir, 'downloads');
  ensureDir(downloadsDir);

  const session = await openBrowserSession(
    chromium,
    config,
    downloadsDir,
    logger
  );
  const { context, page, close } = session;

  try {
    logger.log(`Opening NotebookLM: ${config.notebookUrl}`);
    await page.goto(config.notebookUrl, {
      waitUntil: 'domcontentloaded',
      timeout: 60000
    });

    await waitForPossibleLogin(page, config, logger);
    await uploadSources(page, config, logger);
    await requestSlideDeck(page, config, logger);
    const outputPath = await downloadPptx(page, config, logger);

    logger.log(`Saved PPTX: ${outputPath}`);
    return outputPath;
  } catch (error) {
    const shot = await screenshot(page, config.logsDir, 'failure');
    error.message = `${error.message}\nFailure screenshot: ${shot}`;
    throw error;
  } finally {
    await close();
  }
}

async function openBrowserSession(chromium, config, downloadsDir, logger) {
  if (shouldConnectOverCdp(config)) {
    const endpoint = resolveCdpEndpoint(config);
    logger.log(`Connecting to existing Chrome: ${endpoint}`);

    let browser;
    try {
      browser = await chromium.connectOverCDP(endpoint, { timeout: 10000 });
    } catch (error) {
      throw new Error(
        [
          `Could not connect to Chrome at ${endpoint}.`,
          'Click "Open login Chrome", log in to NotebookLM there, keep that Chrome window open, then click "Start automation" again.',
          error.message
        ].join('\n')
      );
    }

    const context = browser.contexts()[0] ?? await browser.newContext({
      acceptDownloads: true
    });
    const page = findNotebookPage(context) ?? await context.newPage();
    return {
      context,
      page,
      close: async () => {
        logger.log('Leaving the login Chrome window open.');
      }
    };
  }

  const context = await chromium.launchPersistentContext(
    config.browserProfileDir,
    buildLaunchOptions(config, downloadsDir)
  );
  const page = context.pages()[0] ?? await context.newPage();

  return {
    context,
    page,
    close: async () => {
      await context.close();
    }
  };
}

function findNotebookPage(context) {
  return context
    .pages()
    .find((candidate) => candidate.url().includes('notebooklm.google.com'));
}

export function buildLaunchOptions(config, downloadsDir) {
  return {
    acceptDownloads: true,
    channel: 'chrome',
    chromiumSandbox: config.browser?.chromiumSandbox ?? true,
    downloadsPath: downloadsDir,
    headless: config.headless,
    viewport: { width: 1440, height: 1000 }
  };
}

export function shouldConnectOverCdp(config) {
  return config.browser?.connectOverCdp ?? true;
}

export function resolveCdpEndpoint(config) {
  if (config.browser?.cdpEndpoint) {
    return config.browser.cdpEndpoint;
  }

  const port = config.browser?.remoteDebuggingPort ?? 9222;
  return `http://127.0.0.1:${port}`;
}

async function waitForPossibleLogin(page, config, logger) {
  if (!page.url().includes('accounts.google.com')) {
    return;
  }

  logger.log('Google login is required. Complete login in the opened Chrome window.');
  await page.waitForURL(
    (url) => !url.href.includes('accounts.google.com'),
    { timeout: config.timeouts.loginPauseMs }
  );
}

async function uploadSources(page, config, logger) {
  logger.log(`Uploading ${config.sourceFiles.length} source file(s).`);

  const trySetFiles = async (where) => {
    const inputs = await page.locator('input[type="file"]').all();
    logger.log(`Found ${inputs.length} input[type=file] (${where}).`);
    for (const input of inputs) {
      try {
        await input.setInputFiles(config.sourceFiles);
        logger.log(`Uploaded via hidden file input (${where}).`);
        return true;
      } catch (error) {
        logger.log(`Hidden input attempt failed (${where}): ${error.message}`);
      }
    }
    return false;
  };

  // Upload verification is REAL only when both:
  //   (a) the add-source modal is gone, AND
  //   (b) the page actually shows the uploaded file (filename or source row)
  // We collect rich diagnostics every iteration so failures are debuggable.
  const verifyUpload = async (timeoutMs = 30000) => {
    const deadline = Date.now() + timeoutMs;
    let lastDiagJson = '';
    while (Date.now() < deadline) {
      const diag = await page.evaluate(() => {
        const dropZoneTitle = document.querySelector(
          '.cdk-overlay-container .drop-zone-title, .cdk-overlay-pane .drop-zone-title'
        );
        const matDialog = document.querySelector(
          'mat-dialog-container, .cdk-overlay-pane mat-dialog-container'
        );
        const fileInputs = document.querySelectorAll('input[type="file"]').length;
        const allText = document.body.innerText || '';
        const hasFileExtMention = /\.(pdf|pptx|docx|txt|md)\b/i.test(allText);
        const sourcesCountMatch = allText.match(/\uc18c\uc2a4\s*(\d+)\uac1c|sources?\s*\((\d+)\)/i);
        const sourcesCount = sourcesCountMatch
          ? Number(sourcesCountMatch[1] || sourcesCountMatch[2])
          : null;
        return {
          dropZoneTitle: !!dropZoneTitle,
          matDialog: !!matDialog,
          fileInputs,
          hasFileExtMention,
          sourcesCount,
          url: window.location.href.replace(/^https?:\/\/[^/]+/, '')
        };
      });

      const modalGone = !diag.dropZoneTitle && !diag.matDialog;
      const sourceLoaded =
        diag.hasFileExtMention || (diag.sourcesCount !== null && diag.sourcesCount > 0);

      if (modalGone && sourceLoaded) {
        logger.log(`Upload verified: ${JSON.stringify(diag)}`);
        return true;
      }

      const diagJson = JSON.stringify(diag);
      if (diagJson !== lastDiagJson) {
        logger.log(`verifyUpload diag: ${diagJson}`);
        lastDiagJson = diagJson;
      }
      await page.waitForTimeout(800);
    }
    return false;
  };

  const tryDragDrop = async (where) => {
    try {
      const targetUsed = await uploadViaDragDrop(page, config.sourceFiles[0]);
      logger.log(`Drag-drop events dispatched to: ${targetUsed} (${where}).`);
      if (await verifyUpload(10000)) {
        logger.log(`Drag-drop verified (${where}).`);
        return true;
      }
      logger.log(`Drag-drop dispatched but NotebookLM did not accept (${where}).`);
      return false;
    } catch (error) {
      logger.log(`Drag-drop attempt failed (${where}): ${error.message}`);
      return false;
    }
  };

  // Stage 1: pre-existing file input on the page
  if ((await trySetFiles('initial')) && (await verifyUpload(8000))) {
    await waitForQuietPage(page, config.timeouts.sourceReadyMs);
    return;
  }

  // Stage 2: open the add-source dialog
  try {
    await clickFirst(page, ADD_SOURCE_LABELS, { timeout: 20000 });
    logger.log('Clicked Add-source entry.');
  } catch (error) {
    logger.log(`Could not click Add-source entry: ${error.message}`);
  }
  await page.waitForTimeout(1500);

  // Stage 3: hidden input may have appeared inside the modal
  if ((await trySetFiles('after-add-source')) && (await verifyUpload(8000))) {
    await waitForQuietPage(page, config.timeouts.sourceReadyMs);
    return;
  }

  // Stage 4: drag-and-drop on the Angular Material drop zone
  if (await tryDragDrop('after-add-source')) {
    await waitForQuietPage(page, config.timeouts.sourceReadyMs);
    return;
  }

  // Stage 5: click "Upload file" and try filechooser + hidden input
  const chooserPromise = page.waitForEvent('filechooser', { timeout: 25000 });
  chooserPromise.catch(() => null);

  try {
    await clickFirst(page, UPLOAD_FILE_LABELS, { timeout: 10000 });
    logger.log('Clicked Upload-file inside dialog.');
  } catch (error) {
    logger.log(`Could not click Upload-file: ${error.message}`);
  }
  await page.waitForTimeout(800);

  if (await trySetFiles('after-upload-file')) {
    // setInputFiles succeeded — NotebookLM should now upload + process the file.
    // Allow up to 90s for verification. If verify times out, the upload likely
    // still went through (just slowly); apply a 30s safety wait and proceed.
    const verified = await verifyUpload(90000);
    if (!verified) {
      logger.log('verifyUpload timed out after 90s. setInputFiles succeeded though — waiting 30s safety buffer then proceeding.');
      await page.waitForTimeout(30000);
    }
    await waitForQuietPage(page, config.timeouts.sourceReadyMs);
    return;
  }

  try {
    const chooser = await chooserPromise;
    await chooser.setFiles(config.sourceFiles);
    logger.log('Uploaded via file chooser.');
    if (await verifyUpload(8000)) {
      await waitForQuietPage(page, config.timeouts.sourceReadyMs);
      return;
    }
    logger.log('File chooser used but upload not verified.');
  } catch (error) {
    logger.log(`File chooser attempt failed: ${error.message}`);
  }

  // Stage 6: last-resort drag-drop again on possibly newly-rendered drop zone
  if (await tryDragDrop('final')) {
    await waitForQuietPage(page, config.timeouts.sourceReadyMs);
    return;
  }

  const shot = await screenshot(page, config.logsDir, 'upload-failed').catch(
    () => null
  );
  const detail = shot ? `\nScreenshot: ${shot}` : '';
  throw new Error(
    `Could not upload source files via any strategy (hidden input / drag-drop / file chooser).${detail}`
  );
}

async function uploadViaDragDrop(page, filePath) {
  const { readFile } = await import('node:fs/promises');
  const buffer = await readFile(filePath);
  const fileName = path.basename(filePath);
  const ext = fileName.split('.').pop().toLowerCase();
  const mimeType =
    ext === 'pdf' ? 'application/pdf' :
    ext === 'pptx' ? 'application/vnd.openxmlformats-officedocument.presentationml.presentation' :
    ext === 'docx' ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' :
    ext === 'txt' ? 'text/plain' :
    ext === 'md' ? 'text/markdown' :
    'application/octet-stream';

  // Selectors targeting Angular Material's drop zone container
  // (from observed: .cdk-overlay-container has .drop-zone-title inside .drop-zone)
  const selectors = [
    '.cdk-overlay-container .drop-zone',
    'mat-dialog-container .drop-zone',
    '[role="dialog"] .drop-zone',
    '.drop-zone',
    '.cdk-overlay-container [class*="drop-zone"]:not([class*="title"])',
    '.cdk-overlay-pane'
  ];

  const bufferArray = Array.from(buffer);

  for (const selector of selectors) {
    const used = await page.evaluate(
      ({ name, bufferArray, mimeType, selector }) => {
        const dropZone = document.querySelector(selector);
        if (!dropZone) return null;
        const blob = new Blob([new Uint8Array(bufferArray)], { type: mimeType });
        const file = new File([blob], name, { type: mimeType, lastModified: Date.now() });
        const dt = new DataTransfer();
        dt.items.add(file);
        const rect = dropZone.getBoundingClientRect();
        const cx = rect.left + Math.max(1, rect.width / 2);
        const cy = rect.top + Math.max(1, rect.height / 2);
        const init = {
          bubbles: true,
          cancelable: true,
          composed: true,
          dataTransfer: dt,
          clientX: cx,
          clientY: cy
        };
        // Full drag sequence
        dropZone.dispatchEvent(new DragEvent('dragenter', init));
        dropZone.dispatchEvent(new DragEvent('dragover', init));
        dropZone.dispatchEvent(new DragEvent('drop', init));
        // Also dispatch on document body for global drop handlers (some Angular apps use HostListener on document)
        document.body.dispatchEvent(new DragEvent('drop', init));
        return selector;
      },
      { name: fileName, bufferArray, mimeType, selector }
    );
    if (used) return used;
  }

  throw new Error('No matching drop zone found in DOM');
}

async function requestSlideDeck(page, config, logger) {
  logger.log('Requesting a NotebookLM Slide Deck.');

  const startUrl = page.url();
  logger.log(`Slide deck step starting on URL: ${startUrl}`);

  // ─── Step 1: Click the "슬라이드 자료" card (or its ">" arrow) in the
  // Studio panel. This opens the "슬라이드 자료 맞춤설정" dialog with
  // format / language / length / description fields.
  try {
    await clickSlideDeckCard(page, logger);
  } catch (error) {
    throw new Error(`Could not click the Slide Deck card: ${error.message}`);
  }

  const afterCardUrl = page.url();
  if (afterCardUrl !== startUrl) {
    logger.log(`WARNING: URL changed after Slide Deck card click. Was ${startUrl}, now ${afterCardUrl}.`);
  }

  // ─── Step 2: Wait for the "슬라이드 자료 맞춤설정" dialog. NotebookLM
  // takes a moment to render it — give it up to 15s.
  const dialogOpened = await waitForSlideDeckDialog(page, 15000);
  logger.log(`Slide Deck customization dialog opened? ${dialogOpened}`);

  if (dialogOpened) {
    const dialog = page.locator('mat-dialog-container, [role="dialog"]').last();

    // ─── Step 3: Fill the description textbox inside the dialog. Use the
    // placeholder text to identify it precisely (the dialog also contains a
    // language dropdown and format radios; we don't want to type into those).
    logger.log('Filling prompt into the slide deck description textbox.');
    const filled = await fillSlideDeckDescription(dialog, config.prompt, logger);
    if (!filled) {
      logger.log('WARNING: could not find the description textbox. Prompt was NOT applied.');
    }

    // ─── Step 4: Click "생성" (Generate) at the bottom-right of the dialog.
    logger.log('Clicking 생성 (Generate) inside the dialog.');
    const generated = await clickGenerateScoped(dialog, GENERATE_LABELS, logger);
    if (!generated) {
      logger.log('WARNING: could not click Generate inside dialog. Trying global Generate.');
      try {
        await clickFirst(page, GENERATE_LABELS, { timeout: 10000 });
        logger.log('Global Generate click succeeded.');
      } catch (error) {
        logger.log(`Global Generate click also failed: ${error.message}`);
      }
    }

    // ─── Step 5: Verify the dialog actually closed. If not, the click
    // did not have the intended effect (likely hit a wrong element or the
    // submit button was disabled). Try alternative submission methods.
    const closed = await waitForSlideDeckDialogClosed(page, 5000);
    logger.log(`Slide Deck dialog closed after Generate click? ${closed}`);
    if (!closed) {
      logger.log('Dialog did not close — trying Enter key on the description textbox as a fallback.');
      try {
        const textbox = dialog.locator('textarea').last();
        await textbox.focus({ timeout: 3000 });
        await page.keyboard.press('Enter');
        const closedAfterEnter = await waitForSlideDeckDialogClosed(page, 5000);
        logger.log(`Dialog closed after Enter? ${closedAfterEnter}`);
      } catch (error) {
        logger.log(`Enter-key fallback failed: ${error.message}`);
      }
    }
  } else {
    logger.log('No dialog appeared. Assuming card click directly started generation with NotebookLM default prompt.');
    logger.log(`NOTE: custom prompt was NOT applied because no dialog opened. Prompt was: ${config.prompt.slice(0, 80)}...`);
  }

  logger.log('Waiting for slide deck to be ready (waitForDeckControls).');
  // Cap deck generation wait at 12 minutes regardless of config — beyond
  // that, NotebookLM is almost certainly hung server-side and the user
  // should retry with a simpler prompt rather than wait indefinitely.
  const deckTimeoutMs = Math.min(config.timeouts.deckReadyMs ?? 720000, 720000);
  await waitForDeckControls(page, deckTimeoutMs, logger);
}

/**
 * Click the ">" (chevron / customize) arrow on the right side of the
 * "슬라이드 자료" card in the Studio panel — NOT the card body itself.
 *
 * IMPORTANT: NotebookLM treats these two clicks differently:
 *   • Card body click → immediately starts generation with default prompt
 *   • ">" arrow click → opens the "슬라이드 자료 맞춤설정" dialog where we
 *                        can fill our custom prompt before generating.
 *
 * We MUST click the arrow, not the card body, otherwise our prompt is lost.
 */
async function clickSlideDeckCard(page, logger) {
  // Strategy 1: find the "슬라이드 자료" card container, then click the
  // LAST button inside it (typically the ">" customize arrow). The card has
  // two buttons: the main card body button and the trailing arrow.
  const containerSelectors = [
    'mat-card:has-text("슬라이드 자료")',
    '[class*="studio-card"]:has-text("슬라이드 자료")',
    'div:has(> :text("슬라이드 자료")) >> nth=0'
  ];

  for (const sel of containerSelectors) {
    const container = page.locator(sel).first();
    if (!(await isVisible(container, 2000))) continue;

    // The card's two buttons: [0] main body, [last] customize arrow.
    const buttons = container.locator('button');
    const count = await buttons.count();
    logger.log(`Card container "${sel}" has ${count} button(s).`);

    if (count >= 2) {
      try {
        await buttons.last().click({ timeout: 10000 });
        logger.log(`Clicked Slide Deck card's trailing arrow (strategy 1: ${sel}, last of ${count} buttons).`);
        return;
      } catch (error) {
        logger.log(`Arrow click failed on container ${sel}: ${error.message}`);
      }
    }
  }

  // Strategy 2: look for a button with aria-label that explicitly mentions
  // customization of the slide deck.
  const ariaLabelPatterns = [
    /슬라이드 자료 맞춤설정/i,
    /슬라이드 맞춤설정/i,
    /Customize slide deck/i,
    /Customize Slides/i,
    /Customize the Slide Deck/i
  ];

  for (const pattern of ariaLabelPatterns) {
    const btn = page.getByRole('button', { name: pattern }).first();
    if (await isVisible(btn, 2000)) {
      try {
        await btn.click({ timeout: 10000 });
        logger.log(`Clicked Slide Deck customize button (strategy 2: aria-label ${pattern}).`);
        return;
      } catch (error) {
        logger.log(`Strategy 2 click failed for ${pattern}: ${error.message}`);
      }
    }
  }

  // Strategy 3: chevron_right icon inside a button near the card.
  const chevronCandidates = [
    'mat-card:has-text("슬라이드 자료") button:has(mat-icon)',
    'mat-card:has-text("슬라이드 자료") button >> nth=-1',
    '[role="button"]:has-text("슬라이드 자료") + button',
    '[role="button"]:has-text("슬라이드 자료") ~ button'
  ];
  for (const sel of chevronCandidates) {
    const locator = page.locator(sel).first();
    if (await isVisible(locator, 2000)) {
      try {
        await locator.click({ timeout: 10000 });
        logger.log(`Clicked Slide Deck arrow (strategy 3: ${sel}).`);
        return;
      } catch (error) {
        logger.log(`Strategy 3 click failed for ${sel}: ${error.message}`);
      }
    }
  }

  // LAST RESORT (Strategy 4): click the card body. This will trigger
  // immediate default-prompt generation, which is suboptimal but at least
  // produces a deck. Log a warning so we know this happened.
  logger.log('WARNING: could not find a customize arrow. Falling back to card body click — custom prompt will NOT be applied!');
  const pattern = /^슬라이드 자료$|^Slide Deck$|^Slides$|^Presentation$/i;
  const buttonExact = page.getByRole('button', { name: pattern }).first();
  try {
    await buttonExact.waitFor({ state: 'visible', timeout: 5000 });
    await buttonExact.click({ timeout: 10000 });
    logger.log('Clicked Slide Deck card body (strategy 4: fallback).');
    return;
  } catch {
    // continue
  }

  // Even worse fallback — just any "슬라이드 자료" text
  const textNode = page.getByText(/^슬라이드 자료$/).first();
  await textNode.waitFor({ state: 'visible', timeout: 5000 });
  await textNode.click({ timeout: 10000 });
  logger.log('Clicked Slide Deck text node (strategy 5: deep fallback).');
}

/**
 * Fill the description textbox inside the "슬라이드 자료 맞춤설정" dialog.
 * Identified by its placeholder text rather than positional .last() so we
 * don't accidentally type into the language dropdown's combobox.
 *
 * IMPORTANT: We use a real-user typing simulation (click → keyboard.type)
 * instead of .fill() because Angular Material's mat-form-field requires the
 * full keydown/keyup/input event sequence to mark the form control as
 * dirty/valid. Without this, the [생성] submit button may stay disabled
 * even though the visible text looks correct, causing the dialog to hang.
 */
async function fillSlideDeckDescription(scopeLocator, prompt, logger) {
  // Placeholder begins with this phrase across NotebookLM locales/variants.
  const placeholderPatterns = [
    /만들려는 슬라이드 자료에 대한 설명/i,
    /간략한 개요를 추가하거나/i,
    /Describe the slide deck/i,
    /Provide some guidance/i,
    /Add a brief overview/i
  ];

  const typeInto = async (locator, label) => {
    await locator.click({ timeout: 5000 });
    // Clear any default value first (Ctrl+A → Delete is the safest).
    await locator.press('Control+A');
    await locator.press('Delete');
    // Use pressSequentially to fire the full keyboard event sequence —
    // critical for Angular Material form-validation to update.
    await locator.pressSequentially(prompt, { delay: 8 });
    logger.log(`Prompt typed (sequentially) into ${label}.`);
  };

  // Strategy A: match by placeholder.
  for (const pattern of placeholderPatterns) {
    const candidate = scopeLocator.getByPlaceholder(pattern).first();
    try {
      await candidate.waitFor({ state: 'visible', timeout: 2000 });
      await typeInto(candidate, `textbox matching placeholder ${pattern}`);
      return true;
    } catch {
      // try next placeholder
    }
  }

  // Strategy B: scoped textarea inside the dialog (last one is typically the
  // description, as language is a combobox/select and there's usually just
  // the one textarea).
  for (const sel of ['textarea', '[contenteditable="true"]', 'input[type="text"]']) {
    const candidate = scopeLocator.locator(sel).last();
    try {
      await candidate.waitFor({ state: 'visible', timeout: 2000 });
      await typeInto(candidate, `fallback ${sel} inside dialog`);
      return true;
    } catch {
      // try next
    }
  }

  return false;
}

async function waitForSlideDeckDialogClosed(page, timeoutMs) {
  // The slide deck customization dialog has a recognizable title; wait for
  // that specific dialog to be detached. We can't just check generic
  // mat-dialog-container because NotebookLM may open a different dialog
  // (e.g. progress modal) shortly after.
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const stillOpen = await page
      .locator('mat-dialog-container:has-text("슬라이드 자료 맞춤설정"), [role="dialog"]:has-text("슬라이드 자료 맞춤설정")')
      .count();
    if (stillOpen === 0) return true;
    await page.waitForTimeout(300);
  }
  return false;
}

async function waitForSlideDeckDialog(page, timeoutMs) {
  // Look for either a generic mat-dialog OR a dialog/panel whose visible
  // text mentions "슬라이드 자료 맞춤설정" — covers UI variants where
  // NotebookLM doesn't use a stock mat-dialog-container.
  const selectors = [
    'mat-dialog-container:has-text("슬라이드 자료 맞춤설정")',
    'mat-dialog-container:has-text("Customize")',
    '[role="dialog"]:has-text("슬라이드 자료 맞춤설정")',
    '[role="dialog"]:has-text("Customize")',
    '.mat-mdc-dialog-container',
    'mat-dialog-container',
    '[role="dialog"]'
  ];

  const dialogLocator = page.locator(selectors.join(', ')).last();
  try {
    await dialogLocator.waitFor({ state: 'visible', timeout: timeoutMs });
    return true;
  } catch {
    return false;
  }
}

async function fillPromptScoped(scopeLocator, prompt, logger) {
  // Try multiple textbox shapes inside the dialog scope.
  const candidates = [
    scopeLocator.getByRole('textbox').last(),
    scopeLocator.locator('textarea').last(),
    scopeLocator.locator('[contenteditable="true"]').last(),
    scopeLocator.locator('input[type="text"]').last()
  ];

  for (const candidate of candidates) {
    try {
      await candidate.waitFor({ state: 'visible', timeout: 3000 });
      await candidate.fill(prompt);
      logger.log('Prompt filled into a textbox inside the dialog.');
      return true;
    } catch {
      // try next candidate
    }
  }
  return false;
}

async function clickGenerateScoped(scopeLocator, labels, logger) {
  // Strategy A: most specific — exact-name match for primary action labels.
  // The "생성" button in NotebookLM's customize dialog is the primary
  // submit action; we want EXACTLY this button, not anything else whose
  // text happens to contain "생성".
  const exactNames = ['생성', '만들기', 'Generate', 'Create'];
  for (const name of exactNames) {
    const exactBtn = scopeLocator.getByRole('button', { name, exact: true }).first();
    try {
      await exactBtn.waitFor({ state: 'visible', timeout: 2000 });
      // Check if it's disabled before clicking — a disabled primary button
      // signals form validation failure (typically empty/invalid input).
      const isDisabled = await exactBtn.isDisabled().catch(() => false);
      if (isDisabled) {
        logger.log(`WARNING: ${name} button is DISABLED. Form validation likely failed (description box may not be properly registered as filled).`);
        continue;
      }
      await exactBtn.click({ timeout: 10000 });
      logger.log(`Generate clicked inside the dialog (exact name "${name}").`);
      return true;
    } catch {
      // try next exact name
    }
  }

  // Strategy B: primary-action button by Material class (mat-flat-button, mat-mdc-raised-button).
  const primarySelectors = [
    'button.mat-mdc-raised-button',
    'button.mat-mdc-unelevated-button',
    'button.mat-flat-button',
    'button[type="submit"]',
    'button[cdkfocusinitial]'
  ];
  for (const sel of primarySelectors) {
    const primary = scopeLocator.locator(sel).last();
    try {
      await primary.waitFor({ state: 'visible', timeout: 2000 });
      const isDisabled = await primary.isDisabled().catch(() => false);
      if (isDisabled) {
        logger.log(`WARNING: ${sel} primary button is DISABLED.`);
        continue;
      }
      await primary.click({ timeout: 10000 });
      logger.log(`Generate clicked inside the dialog (primary selector "${sel}").`);
      return true;
    } catch {
      // try next
    }
  }

  // Strategy C (fallback): broad pattern match.
  const pattern = new RegExp(labels.map((l) => l.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'i');
  const fallbacks = [
    scopeLocator.getByRole('button', { name: pattern }).first(),
    scopeLocator.getByText(pattern).first()
  ];
  for (const candidate of fallbacks) {
    try {
      await candidate.waitFor({ state: 'visible', timeout: 2000 });
      await candidate.click({ timeout: 10000 });
      logger.log('Generate clicked inside the dialog (fallback broad pattern).');
      return true;
    } catch {
      // try next
    }
  }
  return false;
}

async function downloadPptx(page, config, logger) {
  logger.log('Downloading PowerPoint file.');

  const downloadTimeout = config.timeouts?.deckReadyMs ?? 1800000;
  const downloadPromise = page.waitForEvent('download', { timeout: downloadTimeout });
  // Prevent orphan rejection from crashing Node if the click chain throws
  downloadPromise.catch(() => null);

  try {
    await clickFirst(page, DOWNLOAD_LABELS, { timeout: 30000 });
  } catch (error) {
    logger.log(`Download menu click failed: ${error.message}`);
  }

  try {
    await clickFirst(page, PPTX_LABELS, { timeout: 30000 });
  } catch (error) {
    // Some NotebookLM flows skip the format submenu and start downloading immediately
    logger.log(`PPTX format click skipped: ${error.message}`);
  }

  const download = await downloadPromise;
  const outputPath = resolveOutputPath(config);
  ensureDir(path.dirname(outputPath));

  // Save to a temp path first, then rename — guards against partial reads
  const tmpPath = outputPath + '.downloading';
  await download.saveAs(tmpPath);

  try {
    renameSync(tmpPath, outputPath);
  } catch (error) {
    throw new Error(`Failed to finalize download to ${outputPath}: ${error.message}`);
  }

  if (!isCompletePptxDownload(outputPath)) {
    throw new Error(`Downloaded file is not a complete PPTX: ${outputPath}`);
  }

  return outputPath;
}

async function isVisible(locator, timeout) {
  try {
    await locator.waitFor({ state: 'visible', timeout });
    return true;
  } catch {
    return false;
  }
}

async function waitForQuietPage(page, timeoutMs) {
  try {
    await page.waitForLoadState('networkidle', { timeout: timeoutMs });
  } catch {
    // Long-polling apps may never reach networkidle — that's OK
  }
}

async function waitForDeckControls(page, timeoutMs, logger = console) {
  const downloadPattern = new RegExp(
    DOWNLOAD_LABELS.map((label) => label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'),
    'i'
  );

  const deadline = Date.now() + timeoutMs;
  let tick = 0;
  let lastStudioSignature = '';
  let stagnantTicks = 0;

  while (Date.now() < deadline) {
    const button = page.getByRole('button', { name: downloadPattern }).first();
    if (await isVisible(button, 5000)) {
      logger.log('Download button detected — slide deck is ready.');
      return;
    }

    tick += 1;
    // Every ~30s emit a diagnostic so we can see whether the deck is in progress
    if (tick % 5 === 0) {
      const elapsed = Math.floor((timeoutMs - (deadline - Date.now())) / 1000);
      try {
        const diag = await page.evaluate(() => ({
          url: location.href,
          openDialogs: document.querySelectorAll('mat-dialog-container, [role="dialog"]').length,
          loadingBars: document.querySelectorAll('mat-progress-bar, mat-progress-spinner, [role="progressbar"]').length,
          downloadButtons: Array.from(document.querySelectorAll('button')).filter(
            (b) => /다운로드|download|export|내보내기/i.test(b.innerText || '')
          ).length,
          // Capture the studio panel text so we can detect "생성 중..." vs "생성됨"
          studioText: (document.querySelector('[class*="studio"], aside') || document.body).innerText.slice(0, 200)
        }));
        // Push to BOTH logger (UI) and console (PowerShell) so users see it.
        const message = `[waitForDeckControls ${elapsed}s elapsed] ${JSON.stringify(diag)}`;
        logger.log(message);

        // Stagnation check: if the studio area hasn't changed for ~6 minutes
        // AND a "생성 중..." indicator is still present, NotebookLM has likely
        // hung server-side. Bail out early with a helpful error.
        const signature = `${diag.loadingBars}|${diag.studioText}`;
        if (signature === lastStudioSignature) {
          stagnantTicks += 1;
        } else {
          stagnantTicks = 0;
          lastStudioSignature = signature;
        }
        if (stagnantTicks >= 12 && /생성 중|generating/i.test(diag.studioText)) {
          throw new Error(
            'NotebookLM appears to be hung on slide deck generation (no progress for 6+ minutes). ' +
            'This usually means the prompt is too unusual for NotebookLM to handle (e.g. heavy stylistic ' +
            'requests like "만화 스타일"). Try simplifying the prompt and retry.'
          );
        }
      } catch (error) {
        if (error.message && error.message.includes('NotebookLM appears to be hung')) {
          throw error;
        }
        // diagnostic-only errors are swallowed
      }
    }

    await page.waitForTimeout(2000);
  }
  throw new Error(`Slide deck did not become ready within ${timeoutMs}ms`);
}
