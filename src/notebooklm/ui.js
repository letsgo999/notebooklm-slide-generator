import { mkdirSync } from 'node:fs';
import path from 'node:path';

export function labelPattern(labels) {
  const escapedLabels = labels.map((label) => escapeRegExp(label));
  return new RegExp(escapedLabels.join('|'), 'i');
}

export async function clickFirst(page, labels, options = {}) {
  const pattern = labelPattern(labels);
  const timeout = options.timeout ?? 15000;
  const roles = options.roles ?? ['button', 'menuitem', 'link', 'tab'];

  for (const role of roles) {
    const locator = page.getByRole(role, { name: pattern }).first();
    if (await canUse(locator, timeout / 6)) {
      await locator.click({ timeout });
      return;
    }
  }

  const textLocator = page.getByText(pattern).first();
  if (await canUse(textLocator, timeout / 6)) {
    await textLocator.click({ timeout });
    return;
  }

  throw new Error(`Could not find clickable UI label: ${labels.join(' | ')}`);
}

export async function fillPrompt(page, prompt) {
  const textbox = page.getByRole('textbox').last();
  if (await canUse(textbox, 5000)) {
    await textbox.fill(prompt);
    return;
  }

  const textarea = page.locator('textarea').last();
  if (await canUse(textarea, 5000)) {
    await textarea.fill(prompt);
    return;
  }

  const editable = page.locator('[contenteditable="true"]').last();
  if (await canUse(editable, 5000)) {
    await editable.fill(prompt);
    return;
  }

  throw new Error('Could not find a prompt input box in NotebookLM.');
}

export async function screenshot(page, logsDir, name) {
  mkdirSync(logsDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filePath = path.join(logsDir, `${stamp}-${name}.png`);
  await page.screenshot({ path: filePath, fullPage: true });
  return filePath;
}

async function canUse(locator, timeout) {
  try {
    await locator.waitFor({ state: 'visible', timeout });
    return true;
  } catch {
    return false;
  }
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
