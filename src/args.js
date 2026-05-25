const COMMANDS = new Set(['run', 'check', 'ui', 'help']);

export function parseArgs(argv = process.argv.slice(2)) {
  if (argv.length === 0 || argv.includes('--help') || argv.includes('-h')) {
    return {
      command: 'help',
      configPath: undefined,
      help: true,
      port: undefined,
      open: false
    };
  }

  const command = argv[0];
  if (!COMMANDS.has(command)) {
    throw new Error(`Unknown command: ${command}`);
  }

  if (command === 'help') {
    return {
      command,
      configPath: undefined,
      help: true,
      port: undefined,
      open: false
    };
  }

  const configPath = readOption(argv, '--config');
  if (!configPath) {
    throw new Error(`Missing --config for "${command}".`);
  }

  return {
    command,
    configPath,
    help: false,
    port: parsePort(readOption(argv, '--port')),
    open: argv.includes('--open')
  };
}

export function usage() {
  return [
    'NotebookLM Slide Generator',
    '',
    'Usage:',
    '  node src/cli.js check --config config.local.json',
    '  node src/cli.js ui --config config.local.json',
    '  node src/cli.js run --config config.local.json',
    '',
    'Commands:',
    '  check    Validate local config, source files, and prompt.',
    '  ui       Start a local browser UI for editing config.local.json.',
    '  run      Open Chrome and automate NotebookLM Slide Deck download.',
    '',
    'Options:',
    '  --config <path>   Path to JSON config file.',
    '  --port <number>   Local UI port. Default: 3173.',
    '  --open            Open the local UI in the default browser.',
    '  --help            Show this help text.'
  ].join('\n');
}

export function requiresValidatedConfig(command) {
  return command === 'check' || command === 'run';
}

function readOption(argv, optionName) {
  const equalsArg = argv.find((arg) => arg.startsWith(`${optionName}=`));
  if (equalsArg) {
    return equalsArg.slice(optionName.length + 1);
  }

  const index = argv.indexOf(optionName);
  if (index === -1) {
    return undefined;
  }

  return argv[index + 1];
}

function parsePort(value) {
  if (value === undefined) {
    return undefined;
  }

  const port = Number.parseInt(value, 10);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid --port value: ${value}`);
  }
  return port;
}
