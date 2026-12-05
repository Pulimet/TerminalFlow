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
| **`src/extension.ts`** | **[ENTRY POINT]** The main entry file where the extension is activated and dependencies are initialized. | Backend |
| `src/providers/TerminalFlowProvider.ts` | Manages the Webview View, handling initialization and message passing between the UI and backend. | Backend |
| `src/providers/messageHandler.ts` | Handles messages sent from the Webview (save, delete, move, import/export, clipboard, etc.). | Backend |
| `src/services/CommandRunner.ts` | Handles the execution of individual shell commands in the VS Code integrated terminal. | Backend |
| `src/services/FlowRunner.ts` | Handles the execution of flows (sequences of commands, sleep, and echo steps). | Backend |
| `src/services/TerminalService.ts` | Creates, reuses, and disposes the integrated terminals used by the runners. | Backend |
| `src/services/BaseService.ts` | Generic base class for Command/Flow services (workspace + personal stores, category order, change events). | Backend |
| `src/services/DataManager.ts` | Central entry point for data management, coordinating `CommandService` and `FlowService`. | Backend |
| `src/utils/searchAndRun.ts` | VS Code command handler for searching and running existing commands/flows via Quick Pick. | Backend |
| `src/services/CommandService.ts` | Manages CRUD operations and persistence for Commands (`commands.json`). | Backend |
| `src/services/FlowService.ts` | Manages CRUD operations and persistence for Flows (`flows.json`). | Backend |
| `src/utils/Store.ts` | A generic file-based storage utility used by services to read/write JSON files. | Backend |
| `src/utils/categoryUtils.ts`, `commandUtils.ts`, `common.ts` | Shared helpers for category cleanup, special step resolution (`__sleep`/`__echo`) and title echo, and delays. | Backend |
| `src/webview/App.tsx` | The main React component for the Webview UI, managing state and routing. | Frontend |
| `src/webview/index.tsx` | The entry point for the React application, rendering `App` into the DOM. | Frontend |
| `src/webview/types.ts` | TypeScript interfaces defining the shape of `Command`, `Flow`, and component props. | Shared |
| `src/webview/vscode.d.ts` | Type definitions for the `acquireVsCodeApi` function available in the Webview environment. | Frontend |
| `src/webview/hooks/useExtensionData.ts` | A custom React hook that manages communication with the VS Code extension backend. | Frontend |
| `src/webview/hooks/useCategoryState.ts` | Hook for managing the expanded/collapsed state of categories. | Frontend |
| `src/webview/hooks/useListLogic.ts` | Shared hook for managing list state, filtering/searching, and reordering of items and categories. | Frontend |
| `src/webview/hooks/useCommandActions.ts` | Hook encapsulating all command-level actions (save, delete, duplicate, copy, transfer). | Frontend |
| `src/webview/hooks/useFlowActions.ts` | Hook encapsulating all flow-level actions (save, delete, duplicate, copy as script, transfer). | Frontend |
| `src/webview/components/Command/CommandCategory.tsx` | Renders a collapsible category section containing a list of `CommandItem`s. | Frontend |
| `src/webview/components/Command/CommandForm.tsx` | A form component for creating and editing Commands. | Frontend |
| `src/webview/components/Command/CommandItem.tsx` | Displays a single Command with options to run, edit, or delete it. | Frontend |
| `src/webview/components/Command/CommandActions.tsx` | Action buttons for a command item (run, edit, copy, duplicate, export, delete). | Frontend |
| `src/webview/components/Command/CommandInputs.tsx` | Input fields for `$variable` placeholders found in a command. | Frontend |
| `src/webview/components/Command/CommandView.tsx` | Command tab view wiring the list, form, and command actions together. | Frontend |
| `src/webview/components/Command/CommandList.tsx` | Renders the list of all commands, grouped by category. Includes search and filter logic. | Frontend |
| `src/webview/components/ListActions.tsx` | Reusable toolbar component containing the Search Bar and Expand/Collapse All buttons. | Frontend |
| `src/webview/components/SearchBar.tsx` | A controlled input component for searching through lists. | Frontend |
| `src/webview/components/Flow/FlowCategory.tsx` | Renders a collapsible category section containing a list of `FlowItem`s. | Frontend |
| `src/webview/components/Flow/FlowForm.tsx` | A form for creating and editing Flows. Includes async execution configuration. | Frontend |
| `src/webview/components/Flow/FlowFormHelpers.tsx` | Helper components for `FlowForm` (e.g., inputs for adding Sleep or Echo steps). | Frontend |
| `src/webview/components/Flow/FlowBuilder.tsx` | Manages the sequence of steps and integrates the command picker. | Frontend |
| `src/webview/components/Flow/FlowCommandPicker.tsx` | Picker for adding existing commands, Sleep, or Echo steps. | Frontend |
| `src/webview/components/Flow/FlowView.tsx` | Flow tab view wiring the list, form, and flow actions together. | Frontend |
| `src/webview/components/Layout/Header.tsx` | Header with tab switch, Workspace/Personal scope toggle, and add button. | Frontend |
| `src/webview/components/Flow/FlowItem.tsx` | Displays a single Flow with options to run, edit, delete, and view its steps. | Frontend |
| `src/webview/components/Flow/FlowList.tsx` | Renders the list of all flows, grouped by category. | Frontend |
| `src/webview/components/Flow/FlowStep.tsx` | Renders a single step within a Flow (Command, Sleep, or Echo). | Frontend |
| `src/webview/components/Flow/SequenceBuilder.tsx` | A UI component for reordering and removing steps in a Flow. | Frontend |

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

#### `src/webview/App.tsx`
The root component of the React application.
- Manages the top-level state: `activeTab` (Commands vs Flows) and `view` (List vs Form).
- Delegates actions (`save`, `delete`, `run`) to the backend via `sendMessage`.
- Renders the appropriate view based on state (e.g., `CommandList`, `FlowForm`).

#### `src/webview/hooks/useExtensionData.ts`
A hook to bridge React state with the VS Code Extension backend.
- **`commands` / `flows` state**: Kept in sync with backend data via `updateData` messages.
- **`sendMessage`**: Wrapper around `vscode.postMessage` to send events to the extension.
- Listens for `message` events from the extension to update local state.

#### `src/webview/components/Command/*`
- **`CommandList.tsx`**: Iterates over commands, grouping them by category using `CommandCategory`. Implementation of `useListLogic` happens here to handle search and reordering.
- **`CommandCategory.tsx`**: A collapsible section implementation. Supports reordering of the category itself via up/down buttons.
- **`CommandItem.tsx`**: The visualization of a single command row. Supports reordering logic.
- **`CommandForm.tsx`**: A form for adding/editing commands. Handles local form state before calling `onSave`.
- **`CommandInputs.tsx`**: Renders text inputs for any variables (e.g., `$filename`) found in a command, allowing the user to provide values before execution.
- **`CommandActions.tsx`**: Contains the action buttons for a command item.

#### `src/webview/components/Flow/*`
- **`FlowList.tsx`**, **`FlowCategory.tsx`**, **`FlowItem.tsx`**: Analogous to the Command components but for Flows. Supports search and reordering.
- **`FlowForm.tsx`**: Complex form for creating flows.
    - Uses `FlowBuilder` to manage picking commands and the order of steps.
- **`FlowBuilder.tsx`**: Manages the sequence of steps and integrates the command picker.
- **`FlowCommandPicker.tsx`**: Allows adding existing commands, sleep, or echo steps.
- **`FlowStep.tsx`**: Renders individual steps inside `FlowItem`'s expanded view or `FlowBuilder`. Handles the visual distinction between regular commands, sleep, and echo.

---

## Variable Interpolation

Commands can include variables identified by a `$` prefix (e.g., `echo $message`). When variables are present:
- The UI automatically displays input fields for each variable below the command text.
- Running or copying the command uses the provided input values, replacing `$message` with the user's input.
- If no input is provided, the command might fail or run with empty substitutions depending on the shell, but the capability allows dynamic executions without editing the underlying configuration.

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
