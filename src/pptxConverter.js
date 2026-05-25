import { existsSync, mkdirSync } from 'node:fs';
import { spawn } from 'node:child_process';
import path from 'node:path';

export async function convertPptxToPdf({ inputPath, outputPath, method = 'auto' }) {
  const outputDir = path.dirname(outputPath);
  mkdirSync(outputDir, { recursive: true });

  const methods =
    method === 'auto' ? ['powerpoint', 'libreoffice'] : [method.toLowerCase()];

  const failures = [];
  for (const candidate of methods) {
    try {
      if (candidate === 'powerpoint') {
        await convertWithPowerPoint(inputPath, outputPath);
      } else if (candidate === 'libreoffice') {
        await convertWithLibreOffice(inputPath, outputPath);
      } else {
        throw new Error(`Unknown PPTX conversion method: ${candidate}`);
      }

      if (existsSync(outputPath)) {
        return outputPath;
      }

      failures.push(`${candidate}: output file was not created`);
    } catch (error) {
      failures.push(`${candidate}: ${error.message}`);
    }
  }

  throw new Error(
    [
      `Failed to convert PPTX to PDF: ${inputPath}`,
      'Install Microsoft PowerPoint or LibreOffice, or convert the file to PDF manually.',
      `Attempts: ${failures.join(' | ')}`
    ].join('\n')
  );
}

async function convertWithPowerPoint(inputPath, outputPath) {
  const scriptPath = path.resolve('scripts', 'convert-pptx-to-pdf.ps1');
  if (!existsSync(scriptPath)) {
    throw new Error(`PowerPoint conversion script is missing: ${scriptPath}`);
  }

  await runCommand('powershell.exe', [
    '-NoProfile',
    '-ExecutionPolicy',
    'Bypass',
    '-File',
    scriptPath,
    '-InputPath',
    inputPath,
    '-OutputPath',
    outputPath
  ]);
}

async function convertWithLibreOffice(inputPath, outputPath) {
  const sofficePath = findSoffice();
  if (!sofficePath) {
    throw new Error('LibreOffice soffice executable was not found.');
  }

  const outputDir = path.dirname(outputPath);
  await runCommand(sofficePath, [
    '--headless',
    '--convert-to',
    'pdf',
    '--outdir',
    outputDir,
    inputPath
  ]);

  const expected = path.join(
    outputDir,
    `${path.basename(inputPath, path.extname(inputPath))}.pdf`
  );

  if (expected !== outputPath && existsSync(expected)) {
    await import('node:fs').then(({ renameSync }) =>
      renameSync(expected, outputPath)
    );
  }
}

function findSoffice() {
  const candidates = [
    process.env.LIBREOFFICE_PATH,
    'C:\\Program Files\\LibreOffice\\program\\soffice.exe',
    'C:\\Program Files (x86)\\LibreOffice\\program\\soffice.exe',
    'soffice'
  ].filter(Boolean);

  return candidates.find((candidate) =>
    candidate === 'soffice' || existsSync(candidate)
  );
}

function runCommand(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe']
    });

    let stdout = '';
    let stderr = '';

    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString();
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) {
        resolve({ stdout, stderr });
        return;
      }

      reject(
        new Error(
          [
            `${command} exited with code ${code}`,
            stdout.trim(),
            stderr.trim()
          ]
            .filter(Boolean)
            .join('\n')
        )
      );
    });
  });
}
