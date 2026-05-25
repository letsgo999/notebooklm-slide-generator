# NotebookLM Slide Automation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a local CLI that uploads source files to NotebookLM, requests a Slide Deck with a user prompt, waits for generation, and saves the resulting PowerPoint file into the workspace.

**Architecture:** Use a small Node.js CLI with tested local utilities and a Playwright-backed browser runner. The tested utilities handle config loading, path resolution, output naming, and download validation; the browser runner is intentionally isolated because NotebookLM UI selectors can change.

**Tech Stack:** Node.js 22, built-in `node:test`, Playwright, Chrome persistent browser profile.

---

### Responsibilities

**Codex will handle:**
- Create the local project scaffold.
- Write unit tests before implementation for config and file handling.
- Implement config loading, validation, output naming, and logging.
- Implement the Playwright automation flow with screenshots and long timeouts.
- Add docs and example config files.
- Run local verification commands.

**The user will handle:**
- Provide real source files in `sources/`.
- Provide the desired slide instruction prompt.
- Complete the first Google login in the opened Chrome profile.
- Confirm/adjust NotebookLM UI wording if Google changes labels.
- Run one real end-to-end NotebookLM job after the local tool is ready.

### File Structure

- `package.json`: npm scripts and dependency declarations.
- `.gitignore`: exclude browser profile, downloads, logs, local config, and dependencies.
- `README.md`: setup, login, config, and run instructions.
- `config.example.json`: example automation configuration.
- `prompt.example.txt`: example Slide Deck prompt.
- `src/cli.js`: command-line entry point.
- `src/config.js`: config loading, validation, and path resolution.
- `src/files.js`: output directory, filename, and download validation helpers.
- `src/notebooklm/playwrightRunner.js`: NotebookLM browser automation flow.
- `src/notebooklm/ui.js`: resilient UI locator helpers and diagnostics.
- `test/config.test.js`: config behavior tests.
- `test/files.test.js`: file helper tests.

### Task 1: Project Scaffold and Tests

**Files:**
- Create: `package.json`
- Create: `.gitignore`
- Create: `test/config.test.js`
- Create: `test/files.test.js`

- [ ] **Step 1: Write failing tests**

Add tests for:
- Config defaults are applied.
- Relative source and prompt paths resolve from the config file directory.
- Missing source files produce actionable validation errors.
- Output directory creation is idempotent.
- `.pptx` download candidate detection ignores partial browser downloads.

- [ ] **Step 2: Run tests to verify failure**

Run: `npm.cmd test`

Expected: fails because `src/config.js` and `src/files.js` do not exist yet.

### Task 2: Config and File Utilities

**Files:**
- Create: `src/config.js`
- Create: `src/files.js`

- [ ] **Step 1: Implement minimal config loading**

Implement:
- JSON config parsing.
- Required `sourceFiles`.
- Optional `prompt` or `promptFile`.
- Defaults for `outputDir`, `downloadFileName`, `browserProfileDir`, `headless`, and timeouts.

- [ ] **Step 2: Implement file helpers**

Implement:
- `ensureDir(path)`.
- `isCompletePptxDownload(path)`.
- `resolveOutputPath(config)`.

- [ ] **Step 3: Run tests**

Run: `npm.cmd test`

Expected: all unit tests pass.

### Task 3: Playwright NotebookLM Runner

**Files:**
- Create: `src/notebooklm/playwrightRunner.js`
- Create: `src/notebooklm/ui.js`
- Create: `src/cli.js`

- [ ] **Step 1: Add CLI entry point**

Support:
- `node src/cli.js run --config config.local.json`
- `node src/cli.js check --config config.local.json`

- [ ] **Step 2: Add browser automation flow**

Implement:
- Launch persistent Chrome profile.
- Navigate to `notebookUrl` or NotebookLM home.
- Pause for manual login if needed.
- Upload source files.
- Open Studio Slide Deck flow.
- Fill the prompt.
- Wait for generation with polling.
- Download `PowerPoint (.pptx)`.
- Save the final file to configured output path.
- Save screenshots on failure.

### Task 4: Docs and Examples

**Files:**
- Create: `README.md`
- Create: `config.example.json`
- Create: `prompt.example.txt`

- [ ] **Step 1: Document normal workflow**

Cover:
- Install dependencies.
- Copy example config to local config.
- Put files into `sources/`.
- First-login flow.
- Dry config check.
- Real run.

- [ ] **Step 2: Document failure recovery**

Cover:
- Where screenshots/logs are saved.
- How to rerun after Google login.
- How to adjust labels/selectors if NotebookLM changes UI.

### Task 5: Verification

- [ ] **Step 1: Run unit tests**

Run: `npm.cmd test`

Expected: all tests pass.

- [ ] **Step 2: Run config check against example**

Run: `node src/cli.js check --config config.example.json`

Expected: fails only because example source files do not exist, with a clear message.

- [ ] **Step 3: Install Playwright dependency if needed**

Run: `npm.cmd install`

Expected: creates `node_modules` and `package-lock.json`.

- [ ] **Step 4: Confirm browser-run command is wired**

Run: `node src/cli.js --help`

Expected: prints usage text.
