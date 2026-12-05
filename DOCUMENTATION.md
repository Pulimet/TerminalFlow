# TerminalFlow Project Documentation

## How VS Code Extensions Work

Visual Studio Code extensions are built using Node.js and the VS Code API. They run in a separate process called the **Extension Host**, which ensures that extensions do not block the main VS Code UI.

Key concepts include:
- **Manifest (`package.json`)**: This file is the heart of the extension. It defines metadata (name, version), activation events (when the extension should start), and contribution points (commands, views, keybindings).
- **Activation Event**: Events that trigger the extension to load (e.g., `onStartupFinished`, `onCommand:id`).
- **Entry Point**: The main JavaScript/TypeScript file exported by the extension, where the `activate` function is defined. This function initializes the extension logic.
- **VS Code API**: A set of namespaces (e.g., `vscode.window`, `vscode.commands`) that allow the extension to interact with the editor.
- **Webviews**: Customizable views that run HTML/CSS/JS inside VS Code, communicating with the extension backend via message passing.

In **TerminalFlow**, the extension activates on startup (`onStartupFinished`), initializes a data manager to read configuration, registers commands, and provides a Webview View in the activity bar.

---

## Project Files Overview

| File Path | Description | Type |
|-----------|-------------|------|
| **`src/extension.ts`** | **[ENTRY POINT]** Activates the extension, wires services and registers commands. | Backend |
| `src/providers/TerminalFlowProvider.ts` | Webview view: renders HTML, pushes `updateData` and `runState`, forwards host actions. | Backend |
| `src/providers/messageHandler.ts` | Handles validated webview messages (save, delete, run, pin, pick, import/export, history). | Backend |
| `src/providers/ViewState.ts` | Persists tab, scope, pins and lock state. | Backend |
| `src/services/CommandRunner.ts`, `FlowRunner.ts` | Run commands and flows; resolve variables, cwd/env, confirmations, retries and run tracking. | Backend |
| `src/services/TerminalService.ts` | Creates and reuses terminals, runs step sequences with shell integration and captures the last typed command. | Backend |
| `src/services/RunTracker.ts` | Active runs and the 50-entry run history (stored in workspace state); cancel with Ctrl+C. | Backend |
| `src/services/DetectionService.ts` | Watches project files and builds the read-only Detected list. | Backend |
| `src/services/StatusBar.ts` | Status bar item for active and last runs. | Backend |
| `src/services/ChatParticipant.ts` | `@terminalflow` Copilot Chat participant (`/list`, `/run`). | Backend |
| `src/services/TrustService.ts` | Workspace Trust and command approval. | Backend |
| `src/services/BaseService.ts`, `CommandService.ts`, `FlowService.ts`, `DataManager.ts` | Workspace and personal stores, CRUD, category order and change events. | Backend |
| `src/utils/detect.ts` | Pure parsers for package.json, Makefile, justfile, Gradle, Compose and tasks.json. | Backend |
| `src/utils/flowExport.ts` | Flow export as shell script, Markdown runbook or GitHub Actions workflow. | Backend |
| `src/utils/shell.ts` | Shell detection, quoting, chaining and cwd/env wrapping. | Backend |
| `src/utils/variablePrompt.ts` | Prompts for variables when running outside the sidebar. | Backend |
| `src/utils/searchAndRun.ts` | Quick Pick to search and run commands and flows. | Backend |
| `src/utils/Store.ts`, `categoryUtils.ts`, `commandUtils.ts`, `logger.ts` | Atomic JSON storage and helpers. | Backend |
| `src/shared/types.ts` | Data model and the host/webview message protocol. | Shared |
| `src/shared/validate.ts` | Validation of webview messages and imported files. | Shared |
| `src/shared/variables.ts` | Typed variable parsing and replacement. | Shared |
| `src/shared/search.ts` | Search matching (`#tag`, substring, fuzzy title) and tag parsing. | Shared |
| `schemas/*.schema.json` | JSON schemas for `.terminal/commands.json` and `flows.json`. | Shared |
| `src/webview/App.tsx` | Root component: tabs, lock state, host actions and forms. | Frontend |
| `src/webview/hooks/useExtensionData.ts` | Bridge to the host: data, runs, history, host actions and `requestPick`. | Frontend |
| `src/webview/hooks/useListLogic.ts` | Grouping, filtering and reordering (buttons, keyboard and drag and drop). | Frontend |
| `src/webview/hooks/useCategoryState.ts`, `usePersistedState.ts`, `useCommandActions.ts`, `useFlowActions.ts` | Category expansion, persisted webview state and item actions. | Frontend |
| `src/webview/components/ui.tsx` | Shared primitives: Icon, IconButton, Button, Field, Checkbox, Combobox, StatusIcon, EmptyState, Skeleton. | Frontend |
| `src/webview/components/Layout/Header.tsx` | Tabs, Workspace/Personal toggle and lock. | Frontend |
| `src/webview/components/Toolbar.tsx` | Search, expand/collapse, import/export and add. | Frontend |
| `src/webview/components/ItemList.tsx`, `CategoryHeader.tsx`, `Section.tsx` | Grouped lists with keyboard navigation and drag and drop. | Frontend |
| `src/webview/components/VariableInputs.tsx`, `Form.tsx` | Variable inputs and form building blocks. | Frontend |
| `src/webview/components/Command/*` | Command list, row and form. | Frontend |
| `src/webview/components/Flow/*` | Flow list, row with step timeline, form and step descriptions. | Frontend |
| `src/webview/components/History/HistoryView.tsx` | Running and recent runs. | Frontend |

---

## Detailed File Explanations

### VS Code Configuration

#### `.vscode/launch.json`
This file contains the debugger configuration for the extension.
- **"Run Extension"**: This configuration launches a new VS Code window (Extension Development Host) with the current extension loaded.
    - `preLaunchTask`: Runs the `npm: compile` task before launching to ensure the code is built.
    - `args`: Sets the extension development path to the current workspace.

#### `.vscode/tasks.json`
This file defines tasks that can be run by VS Code.
- **`npm: compile`**: The default build task. It runs the `compile` script from `package.json` (which runs `node esbuild.js`). This ensures the TypeScript code is compiled to JavaScript in the `dist` folder.

### Backend (Extension Process)

#### `src/extension.ts`
This is the **entry point** of the extension.
- **`activate(context)`**:
    - Checks if a workspace folder is open.
    - Initializes `DataManager` for handling data.
    - Initializes `TerminalService`, `CommandRunner` (commands), and `FlowRunner` (flows).
    - Registers the `TerminalFlowProvider` for the Webview.
    - Registers VS Code commands: `terminal-flow.runCommand`, `terminal-flow.runFlow`, `terminal-flow.searchAndRun`, `terminal-flow.openSettings`.
    - Disposes terminals created by `TerminalService` on shutdown.
- **`deactivate()`**: Cleanup function (currently empty).

#### `src/providers/TerminalFlowProvider.ts`
Implements `vscode.WebviewViewProvider` to feed the React app into the Sidebar.
- **`resolveWebviewView`**: Sets up the Webview options (enabling scripts) and HTML content.
- **Message Handling**: Listens for messages from the frontend (`runCommand`, `saveCommand`, `deleteFlow`, etc.) and delegates them to `DataManager` or to the run commands via `vscode.commands.executeCommand`. Message handling lives in `messageHandler.ts`.
- **`_getHtmlForWebview`**: Generates the HTML string, injecting the compiled React script (`dist/webview.js`) and CSS.

#### `src/services/CommandRunner.ts`
Responsible for running single commands and resolving command strings.
- **`runCommand(id, interpolatedCommand?)`**: Fetches command details and sends the command text to the "Terminal Flow" terminal (or a new terminal if `runInNewTerminal` is set). Prints the title first when `terminalFlow.printCommandTitle` is enabled.
- **`resolveCommand(id, shouldPrintTitle)`**: Resolves a command ID or special step to a shell string.

#### `src/services/FlowRunner.ts`
Responsible for running flows.
- **`runFlow(id, fromIndex?)`**: Executes a flow's sequence, optionally starting from a given step.
    - Supports special steps: `__sleep:ms` (pauses execution) and `__echo:text` (prints text).
    - Chains shared-terminal commands using `&&`; commands marked `runInNewTerminal` open their own terminal.

#### `src/services/TerminalService.ts`
Manages terminals. `getTerminal()` returns a singleton terminal named "Terminal Flow", recreated if closed; `createNewTerminal(name)` creates dedicated terminals.

#### `src/services/DataManager.ts`
Central service for data management.
- Instantiates `CommandService` and `FlowService`.
- **File Watching**: Watches for changes in `.terminal/*.json` and triggers updates.
- Exposes `commandService` and `flowService` for use by the provider and runner.

#### `src/services/CommandService.ts` & `src/services/FlowService.ts`
Dedicated services for managing Commands and Flows respectively.
- Use `Store` to read/write to `commands.json` and `flows.json`.
- Handles CRUD operations (get, save, delete) via the shared `BaseService`, covering both workspace (`.terminal`) and personal (`~/.terminal`) storage.
- Manages category order persistence.

#### `src/utils/Store.ts`
A generic helper class for reading and writing JSON files.
- Ensures the target directory and file exist.
- Provides `read()` to parse JSON from disk (handling errors gracefully).
- Provides `write(data)` to save data to disk.

### Frontend (React Webview)

The webview is a React app styled only with VS Code theme variables and codicons (`@vscode/codicons`). It never builds shell text: it sends ids and variable values, and the host resolves and quotes everything.

- **`App.tsx`** switches between the Commands, Flows and History tabs and the command/flow forms, and reacts to host actions (add, edit, lock, import, export, collapse, focus search).
- **`useExtensionData`** keeps `commands`, `flows`, `detected`, `pinned`, `runs` and `history` in sync through `updateData` and `runState` messages. `requestPick` asks the host for a branch, file or flow step and resolves with the result.
- **Lists** (`ItemList`) group items by category. When unlocked, items and categories can be reordered with buttons, `Alt+Up/Down` or drag and drop. Reorders send both scopes' items so nothing is dropped.
- **Run status** for a row comes from `runs["cmd:<id>"]` or `runs["flow:<id>"]`, falling back to the latest history entry.

---

## Variable Interpolation

Commands can contain variables: `$NAME`, `${NAME}` or typed tokens `${name:kind:arg}` where `kind` is `text` (arg is a default), `choice` (arg is `a|b|c`), `branch` or `file`.
- The sidebar shows an input per variable (a drop-down for choices, a picker button for branches and files). Values are remembered per command.
- The host replaces variables with shell-quoted values. A blank plain `$NAME` is left as-is so the shell resolves it from the environment.
- Outside the sidebar (Quick Pick, chat, context menu) the extension prompts for each variable.
- Flows do not prompt: steps use the variable default or first choice.

---

## Search & Run (Quick Pick)

The extension contributes a command to the VS Code Command Palette: `Terminal Flow: Search and Run`.
- When triggered, it presents a native VS Code Quick Pick interface containing all your saved commands and flows.
- Typing filters the list instantly.
- Selecting an item immediately executes it using the `CommandRunner` (commands) or `FlowRunner` (flows).

---

## Clipboard & Duplicate

### Copy to Clipboard
- **Copy Command**: Click the clipboard icon on any command to copy its shell text.
- **Copy Flow Step**: Click the clipboard icon on an individual flow step to copy that step's command.
- **Copy Flow as Script**: Click the script icon in a flow's header to copy the entire sequence as a single chained shell script.

### Duplicate
- **Duplicate Command / Flow**: Click the duplicate icon on any command or flow to instantly create a copy with a " (copy)" suffix, ready to edit.

### Protected Deletion
- **Guarded Command Delete**: Deleting a command that is referenced by existing flows is blocked. The extension displays a warning message listing all affected flows by name.

---

## Export & Import

TerminalFlow allows you to export and import your Commands and Flows to share them with others or backup your configuration.

### Exporting
- **Export All**: Click the Export icon in the header of the Command or Flow list to export all items in the current scope.
- **Export Single Item**: Click the Export icon on an individual command or flow item to export just that item.
- **Flow Dependencies**: When exporting Flows, any Commands used by those Flow steps are automatically included in the export file to ensure the Flow works when imported elsewhere.

### Importing
- Click the Import icon in the header of the Command or Flow list.
- Select a valid JSON file previously exported from TerminalFlow.
- Imported items will overwrite existing items with the same ID, effectively updating them. New items will be added.

## Documentation Website

The public site (https://pulimet.github.io/TerminalFlow/) is an Astro static site in `website/`.

- `npm run dev` in `website/` starts a live preview; `npm run build` writes `website/dist`.
- All copy lives in `website/src/data/content.ts`; styles in `src/styles/global.css`; client behavior in `src/scripts/main.ts`.
- `npm run screenshots` in `website/` compiles the extension and regenerates every screenshot in dark and light themes using the installed VS Code (`website/scripts/screenshots.mjs`). Set `SHOTS`, `THEMES` or `VSCODE_PATH` to narrow or redirect it.
- `.github/workflows/pages.yml` builds and deploys the site on pushes to `main` that change `website/**`.
