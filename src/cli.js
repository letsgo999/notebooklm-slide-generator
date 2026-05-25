#!/usr/bin/env node

import { parseArgs, usage } from './args.js';
import { loadConfig } from './config.js';
import { resolveOutputPath } from './files.js';
import { prepareSourcesForNotebookLm } from './preprocess.js';

async function main() {
  const args = parseArgs(process.argv.slice(2));

  if (args.help) {
    console.log(usage());
    return;
  }

  if (args.command === 'check') {
    const config = loadConfig(args.configPath);
    printConfigSummary(config);
    return;
  }

  if (args.command === 'ui') {
    const { startConfigUiServer } = await import('./configUiServer.js');
    startConfigUiServer({
      configPath: args.configPath,
      port: args.port ?? 3173,
      open: args.open
    });
    return;
  }

  if (args.command === 'run') {
    const config = loadConfig(args.configPath);
    const { runNotebookLmAutomation } = await import(
      './notebooklm/playwrightRunner.js'
    );
    const prepared = await prepareSourcesForNotebookLm(config);
    for (const item of prepared.converted) {
      console.log(`Converted PPTX to PDF: ${item.outputPath}`);
    }
    await runNotebookLmAutomation({ ...config, sourceFiles: prepared.sourceFiles });
  }
}

function printConfigSummary(config) {
  console.log('Config OK');
  console.log(`Notebook URL: ${config.notebookUrl}`);
  console.log(`Sources: ${config.sourceFiles.length}`);
  console.log(`Output: ${resolveOutputPath(config)}`);
  console.log(`Prepared sources: ${config.preparedSourcesDir}`);
  console.log(`Browser profile: ${config.browserProfileDir}`);
  console.log(`Logs: ${config.logsDir}`);
  if (config.sourceFiles.some((filePath) => /\.(pptx|ppt)$/i.test(filePath))) {
    console.log('PPTX conversion: enabled');
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
