import { existsSync } from 'node:fs';
import path from 'node:path';

import { convertPptxToPdf as defaultConvertPptxToPdf } from './pptxConverter.js';
import { ensureDir } from './files.js';

export async function prepareSourcesForNotebookLm(config, dependencies = {}) {
  const convertPptxToPdf =
    dependencies.convertPptxToPdf ?? defaultConvertPptxToPdf;
  const sourceFiles = [];
  const converted = [];

  ensureDir(config.preparedSourcesDir);

  for (const sourceFile of config.sourceFiles) {
    if (!isPowerPointFile(sourceFile)) {
      sourceFiles.push(sourceFile);
      continue;
    }

    if (config.pptxConversion?.enabled === false) {
      throw new Error(
        `PPTX source requires conversion before NotebookLM upload: ${sourceFile}`
      );
    }

    const outputPath = path.join(
      config.preparedSourcesDir,
      `${path.basename(sourceFile, path.extname(sourceFile))}.pdf`
    );

    await convertPptxToPdf({
      inputPath: sourceFile,
      outputPath,
      method: config.pptxConversion?.method ?? 'auto'
    });

    if (!existsSync(outputPath)) {
      throw new Error(`PPTX conversion did not create PDF: ${outputPath}`);
    }

    sourceFiles.push(outputPath);
    converted.push({ inputPath: sourceFile, outputPath });
  }

  return { sourceFiles, converted };
}

function isPowerPointFile(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return ext === '.pptx' || ext === '.ppt';
}
