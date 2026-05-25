import { loadConfig } from './config.js';
import { prepareSourcesForNotebookLm } from './preprocess.js';
import { runNotebookLmAutomation } from './notebooklm/playwrightRunner.js';

export function createRunJobManager({
  configPath,
  loadConfigFn = loadConfig,
  prepareSourcesFn = prepareSourcesForNotebookLm,
  runAutomationFn = runNotebookLmAutomation
}) {
  let currentPromise = null;
  let state = idleState();

  function start() {
    if (state.status === 'running') {
      throw new Error('Automation is already running.');
    }

    state = {
      status: 'running',
      startedAt: new Date().toISOString(),
      finishedAt: null,
      outputPath: null,
      error: null,
      messages: []
    };

    currentPromise = execute();
    return getState();
  }

  async function execute() {
    const logger = {
      log(message) {
        state.messages.push(String(message));
      }
    };

    try {
      logger.log(`Loading config: ${configPath}`);
      const config = loadConfigFn(configPath);
      const prepared = await prepareSourcesFn(config);

      for (const item of prepared.converted) {
        logger.log(`Converted PPTX to PDF: ${item.outputPath}`);
      }

      const outputPath = await runAutomationFn(
        { ...config, sourceFiles: prepared.sourceFiles },
        logger
      );

      state.status = 'completed';
      state.outputPath = outputPath;
      logger.log(`Completed: ${outputPath}`);
    } catch (error) {
      state.status = 'failed';
      state.error = error.message;
      logger.log(`Failed: ${error.message}`);
    } finally {
      state.finishedAt = new Date().toISOString();
      currentPromise = null;
    }
  }

  function getState() {
    return {
      ...state,
      messages: [...state.messages]
    };
  }

  async function waitForIdle() {
    if (currentPromise) {
      await currentPromise;
    }
  }

  return { start, getState, waitForIdle };
}

function idleState() {
  return {
    status: 'idle',
    startedAt: null,
    finishedAt: null,
    outputPath: null,
    error: null,
    messages: []
  };
}
