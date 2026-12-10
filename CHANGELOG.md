# Changelog

All notable changes to this project will be documented in this file.

## [0.0.16] - 2026-12-10

### Added
- Run only one step of a flow, or run from a step to the end, using the play and arrow-down buttons on each step (including the first).
- Copy button for flow steps.
- Tooltips for all buttons, also in IntelliJ.

### Fixed
- The run button no longer moves when the other row buttons appear on hover.

## IntelliJ plugin [1.0.0] - 2026-12-10

### Added
- Run a single flow step or run from a step, copy flow steps, and tooltips for all buttons.

### Fixed
- Removed the non-functional "Export as" button from flows.
- The run button stays in place on hover.

## IntelliJ plugin [0.1.1] - 2026-12-09

### Fixed
- Plugin no longer reports a missing mandatory dependency on IntelliJ IDEA 2025.1 and 2025.2 (JCEF is now an optional module dependency).
- Replaced deprecated and scheduled-for-removal IDE APIs (terminal shell path, terminal widget creation, JCEF query, persistent list values, file and choose dialogs).

## IntelliJ plugin [0.1.0] - 2026-12-09

### Added
- First version of Terminal Flow for IntelliJ IDEA, published on the [JetBrains Marketplace](https://plugins.jetbrains.com/plugin/37166-terminal-flow). It shares the `.terminal` files and the React UI with the VS Code extension.

## [0.0.15] - 2026-12-05

### Added
- **Redesigned sidebar**: codicons, theme-aware components, a History tab, keyboard navigation, drag and drop reordering, inline category rename, skeleton loading, empty states and a responsive narrow layout.
- **Run status and history**: live status per row, step timeline and progress for flows, stop running items, last 50 runs with duration and exit code, Run Last Again.
- **Detected project commands**: package.json scripts, Makefile, justfile, Gradle, Docker Compose and `.vscode/tasks.json`, shown read-only and savable to the workspace.
- **Typed variables**: `${name:text:default}`, `${name:choice:a|b}`, `${name:branch}`, `${name:file}` with remembered values.
- **Command options**: working directory, environment variables, tags, pin and "dangerous" confirmation.
- **Flow options**: continue after a failed step, retries, confirm steps, and Export Flow As shell script, Markdown runbook or GitHub Actions workflow.
- **Integrations**: status bar item, completion notifications, `@terminalflow` Copilot Chat participant, Save Last Terminal Command, view title and context menus, JSON schemas for `.terminal` files.
- **Settings**: `terminalFlow.detectCommands`, `terminalFlow.notifyOnCompletion`, `terminalFlow.statusBar.enabled`.

### Fixed
- Reordering items no longer drops items that belong to the other scope.
- A flow that stops on a failed step now shows a warning.

### Security and reliability
- Workspace commands now need a trusted workspace and a one-time approval; the extension host builds the final command (variable values are shell-quoted, never taken from the webview).
- Webview messages and imported files are validated; the CSP no longer allows inline styles; data files are written atomically with owner-only permissions; corrupt files are backed up to `.bak`.
- Flows stop at the first failing step when shell integration is available; shell-aware chaining for PowerShell.
- New setting `terminalFlow.newTerminalDelay`, keybinding `Cmd/Ctrl+Alt+R` (Search and Run), `/` focuses search, filter and expanded state persist across view reloads.

### Also added
- **Lock/Unlock editing**: The UI is locked by default. Unlock from the header to add, edit, delete, duplicate, transfer, reorder, import/export and rename. Run and Copy always stay available.
- **Custom command step in flows**: Add an inline shell command to a flow without creating a library command.
- **Category rename**: Rename categories inline (unlocked mode). Renaming to an existing category merges them.

### Changed
- **Buttons**: replaced by codicon icon buttons with consistent hover, focus, Run and Delete styling.
- **Variable fallback**: Variables left blank (e.g. `$HOME`) are no longer replaced with an empty string; the shell resolves them from the system environment.

## [0.0.14] - 2026-03-15

### Added
- **Search and Run via Quick Pick**: Added a new VS Code command (`Terminal Flow: Search and Run`) to quickly search and execute existing commands or flows using the native Quick Pick UI.
- **Variable Interpolation**: Added support for variables (e.g. `$variable`) in commands, allowing dynamic user input before execution or copying.

## [0.0.13] - 2026-03-14

### Added
- **Copy to Clipboard**: Added copy-to-clipboard button for individual Commands.
- **Copy Flow Steps**: Added copy-to-clipboard button for individual Flow steps.
- **Copy Flow as Script**: Added button to copy a Flow's entire sequence as a single shell script.
- **Duplicate**: Added duplicate functionality for both Commands and Flows.
- **Protected Command Deletion**: Commands that are referenced by existing Flows can no longer be deleted; a warning lists the Flows using the command.

### Fixed
- **Scope-Aware Category Order**: Fixed category reordering to correctly handle Workspace vs. Personal scope, including proper cleanup of stale category entries.

## [0.0.12] - 2026-02-18

### Added
- **Export/Import**: Added ability to export and import Commands and Flows as JSON files.
    - Support for bulk export/import.
    - Support for exporting individual items.
    - Automatic dependency resolution when exporting Flows (dependent commands are included).
- **Category Autocomplete**: Added autocomplete for category names in the Add Command/Flow forms.    

## [0.0.11] - 2026-02-17

### Added
- **Personal Storage**: Added support for personal commands and flows stored in `~/.terminal`.
- **Storage Toggle**: Added a toggle button in the sidebar to switch between Workspace and Personal storage views.
- **Transfer Capability**: Added "Transfer" button to move commands and flows between Workspace and Personal storage.
- **UI Enhancements**:
    - **Icon Layout**: Improved command/flow item layout by splitting action icons into two rows (Edit/Launch top, Transfer/Delete bottom).
    - **Vertical Centering**: Vertically centered icons for better alignment.
    - **Add Icons**: Updated "Add Command" and "Add Flow" buttons with a proper "+" icon.

## [0.0.10] - 2026-02-17

### Fixed
- **JSON Category Order**: Fixed an issue where deleting a category would corrupt the order of remaining categories.
- **Terminal Execution**: Fixed a bug where all commands in a flow were opening in new terminals, even when not configured to do so.

### Changed
- **Code Improvement**: Refactored `runFlow` and removed duplicate code.

## [0.0.9] - 2026-02-16

### Added
- **Settings**: Added `terminalFlow.printCommandTitle` setting to toggle printing command titles before execution.
- **Flow Control**: Added ability to start a Flow from a specific step (using the "Arrow Down" icon).
- **Async Execution**: Added "Run in new terminal" option for both Commands and Flows.
    - Commands configured for new terminals will launch in their own dedicated instance.
    - Flows can mix shared and new terminal commands seamlessly.
- **Settings Access**: Added a Settings button to the view title bar for quick access to extension configuration.

### Changed
- **Settings UI**: Refined settings search to filter specifically for extension settings (`@ext:AlexeyKorolev.terminal-flow`).


## [0.0.3] - [0.0.8] - 2026-02-16

### Fixed
- **Packaging & Validation**: Fixed marketplace validation issues (README badges, LICENSE link, icon) and excluded build/sensitive files from the package.
- **Stability**: Resolved extension activation issues and a chart synchronization loop error.
- **UI Assets**: Fixed webview stylesheet loading in the packaged extension.


## [0.0.2] - 2026-02-16

### Added
- **Search Bar**: Added a search bar to commands and flows lists for better navigation.
- **Collapsible Categories**: Organized the command list into collapsible categories.
- **Documentation**: Added comprehensive documentation for the extension's architecture and file structure.
- **Extension Activation Debugging**: Fixes and debugging for extension activation issues.

### Changed
- **UI Refactoring**:
    - Refactored reordering UI, removing individual move buttons and consolidating controls in category headers.
    - Improved icon UI for "Expand All" and "Collapse All" buttons.
    - Standardized icon styling across the extension.
- **Codebase Refactoring**:
    - Enforced a 100-line limit for TypeScript/TSX files for better maintainability.
    - Restructured frontend components into dedicated folders.
    - Implemented asynchronous file I/O in the backend `DataManager`.
- **Delete Functionality**: Fixed bugs in the delete button and added confirmation dialogs.

### Fixed
- **Extension Activation**: Resolved issues preventing the extension from activating correctly in some scenarios.
- **Chart Sync Loop**: Fixed "Maximum update depth exceeded" error in chart synchronization (related to previous work).
