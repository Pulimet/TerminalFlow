<h1 align="center">Terminal Flow</h1>

<p align="center">
  Save, organize and run shell commands and multi-step flows from your editor.<br>
  Everything lives in a <code>.terminal</code> folder you can commit and share with your team.
</p>

<p align="center">
  <a href="https://marketplace.visualstudio.com/items?itemName=AlexeyKorolev.terminal-flow"><img alt="VS Code" src="https://img.shields.io/badge/VS%20Code-Install-007ACC?logo=visualstudiocode&logoColor=white"></a>
  <a href="https://plugins.jetbrains.com/plugin/37166-terminal-flow"><img alt="JetBrains Marketplace" src="https://img.shields.io/jetbrains/plugin/v/37166?label=JetBrains&logo=jetbrains"></a>
  <a href="https://plugins.jetbrains.com/plugin/37166-terminal-flow"><img alt="JetBrains downloads" src="https://img.shields.io/jetbrains/plugin/d/37166"></a>
  <a href="LICENSE.txt"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-green"></a>
</p>

<p align="center">
  <a href="https://pulimet.github.io/TerminalFlow/">Website and screenshots</a>
</p>

---

## Why Terminal Flow

- **One place for your commands.** Stop digging through shell history and wikis.
- **Shared with the team.** Commands are plain JSON in `.terminal/`, so Git is your sync.
- **Same files in both IDEs.** The VS Code extension and the IntelliJ plugin read and write the same format, so a project works in either.
- **Repeatable workflows.** Chain commands into flows with retries, confirmations and a live timeline.

## Install

| | VS Code | IntelliJ IDEA |
|---|---|---|
| Marketplace | [Terminal Flow](https://marketplace.visualstudio.com/items?itemName=AlexeyKorolev.terminal-flow) | [Terminal Flow](https://plugins.jetbrains.com/plugin/37166-terminal-flow) |
| In the IDE | **Extensions** (`Cmd/Ctrl+Shift+X`), search "Terminal Flow", **Install** | **Settings > Plugins > Marketplace**, search "Terminal Flow", **Install** |
| Requires | VS Code 1.80+ | IntelliJ-based IDE with the bundled Terminal plugin and JCEF |

## Feature support

✅ supported, ❌ not supported.

| Feature | VS Code | IntelliJ |
|---|:---:|:---:|
| Workspace (`.terminal/`) and personal (`~/.terminal`) storage | ✅ | ✅ |
| Commands with categories, tags, pins and search | ✅ | ✅ |
| Typed variables (text, choices, branch and file pickers) | ✅ | ✅ |
| Flows (command, custom, sleep, echo and confirm steps), run from a step | ✅ | ✅ |
| Per-command working directory, environment and new-terminal option | ✅ | ✅ |
| Dangerous-command confirmation | ✅ | ✅ |
| Import, export, copy and duplicate | ✅ | ✅ |
| Live sync with file edits | ✅ | ✅ |
| Search and Run quick pick (`Cmd/Ctrl+Alt+R`) | ✅ | ✅ |
| Run status with exit codes, stop on failed step, retries | ✅ | ❌ status is `unknown` |
| Run history (last 50 runs) | ✅ persisted | ⚠️ not persisted |
| Detected project commands (npm, Make, just, Gradle, Compose, tasks) | ✅ | ❌ |
| Export flow as script, runbook or GitHub Actions workflow | ✅ | ❌ |
| Status bar item and completion notifications | ✅ | ❌ |
| Save Last Terminal Command | ✅ | ❌ |
| Copilot Chat participant (`@terminalflow`) | ✅ | ❌ |
| Workspace Trust and per-command approval | ✅ | ⚠️ IDE project trust only |
| Extension settings (`terminalFlow.*`) | ✅ | ❌ |

> Exit codes and failure handling rely on VS Code shell integration, which the IntelliJ terminal does not expose.

## Features

### Project and personal storage
Commands and flows live in `.terminal/commands.json` and `.terminal/flows.json` in your workspace, or in `~/.terminal` for personal items. Switch with the **Workspace / Personal** toggle. JSON schemas give validation and autocomplete when editing by hand.

### One-click execution
Run any command from the sidebar and see the status of its last run. Stop a running command or flow from its row.

### Typed variables
Make commands reusable. Values are shell-quoted and remembered per command.

| Syntax | Input |
|---|---|
| `$NAME` or `${NAME}` | Text; left blank, the shell resolves it from the environment |
| `${msg:text:default}` | Text with a default value |
| `${env:choice:dev\|prod}` | Drop-down of choices |
| `${branch:branch}` | Text with a Git branch picker |
| `${path:file}` | Text with a workspace file picker |

Flows do not prompt: their commands use the variable defaults (or the first choice), and plain `$VAR` passes through to the shell.

### Flows
Chain commands into workflows such as *Build, Test, Deploy*. Steps can be saved commands or inline steps: custom shell command, **sleep**, **echo** and **confirm before continuing**. Expand a flow for a live step timeline, or start from any step with **Run from here**.

In VS Code, a flow stops at the first failing step unless **Continue after a failed step** is on, and failed steps can be retried up to 5 times.

### Organize and find
Pin favourites, group by category, add tags and filter with `#tag`. Search matches titles, descriptions, command text and fuzzy titles.

### Safety
- The UI is locked by default. Unlock it from the header to add, edit, delete, reorder or rename. Run and Copy always work.
- Mark a command as **dangerous** to require confirmation before it runs.
- Deleting a command used by a flow is blocked and the affected flows are listed.
- VS Code only: workspace commands run only in a trusted workspace, with optional approval of commands you did not create.

### VS Code extras
- **Detected in project:** read-only commands from `package.json` (npm, pnpm, yarn, bun), Makefile, justfile, Gradle wrapper, Docker Compose and `.vscode/tasks.json`. Run them or save them to your workspace.
- **Export Flow As...** to a shell script, Markdown runbook or GitHub Actions workflow.
- **Status bar and notifications** for active runs and results.
- **Copilot Chat:** `@terminalflow` with `/list` and `/run`.
- **Save Last Terminal Command** from your terminal (needs shell integration).

---

## Usage

1. Open the **Terminal Flow** icon (Activity Bar in VS Code, tool window on the left in IntelliJ).
2. Click the lock in the header to unlock editing, then **+** to add a command or flow.
3. Click ▶ on a row to run it. Fill in variable inputs first if the command has any.

### Keyboard shortcuts

| Key | Action | VS Code | IntelliJ |
|---|---|:---:|:---:|
| `Cmd+Alt+R` / `Ctrl+Alt+R` | Search and Run | ✅ | ✅ (Tools menu) |
| `/` | Focus search | ✅ | ✅ |
| `Up` / `Down`, `Home` / `End` | Move between rows | ✅ | ✅ |
| `Enter` | Run the focused row | ✅ | ✅ |
| `F2` | Edit the focused row (unlocked) | ✅ | ✅ |
| `Delete` | Delete the focused row (unlocked) | ✅ | ✅ |
| `Alt+Up` / `Alt+Down` | Reorder the focused row (unlocked) | ✅ | ✅ |
| `Escape` | Clear search, or cancel a form | ✅ | ✅ |
| `Cmd+Enter` / `Ctrl+Enter` | Save a form | ✅ | ✅ |

### VS Code settings

| Setting | Default | Description |
|---|---|---|
| `terminalFlow.printCommandTitle` | `true` | Echo the title before running a command |
| `terminalFlow.requireApprovalForWorkspaceCommands` | `false` | Confirm `.terminal` commands not created in this workspace |
| `terminalFlow.newTerminalDelay` | `1500` | Fallback wait (ms) for a new terminal without shell integration |
| `terminalFlow.detectCommands` | `true` | Show detected project commands |
| `terminalFlow.notifyOnCompletion` | `long` | Notify when runs finish (`off`, `long`, `always`) |
| `terminalFlow.statusBar.enabled` | `true` | Show the status bar item |

---

## File structure

```
.terminal/
├── commands.json          # Saved commands
├── flows.json             # Saved workflows
├── commandCategories.json # Order of command categories
└── flowCategories.json    # Order of flow categories
```

Personal items use the same layout in `~/.terminal/`. Commit the workspace folder so your team shares the same commands and flows.

---

## Development

Prerequisites: Node.js 18+ and VS Code 1.80+ (JDK 17+ for the IntelliJ plugin).

### VS Code extension

```bash
git clone https://github.com/Pulimet/TerminalFlow.git
cd TerminalFlow
npm install
npm run compile   # or: npm run watch
```

Press `F5` in VS Code to launch the Extension Development Host.

### IntelliJ plugin

The UI is the shared React webview hosted in JCEF.

```bash
npm ci                      # repo root, once
cd intellij
./gradlew test buildPlugin  # builds the webview, then the plugin zip in build/distributions
./gradlew runIde            # sandbox IDE
```

Build against an installed IDE instead of downloading one with `-PlocalIde="/path/to/IntelliJ IDEA.app"`.

Release: push a tag `intellij-vX.Y.Z`. The workflow needs the secrets `CERTIFICATE_CHAIN`, `PRIVATE_KEY`, `PRIVATE_KEY_PASSWORD` and `PUBLISH_TOKEN`.

---

## License

MIT © Alexey Korolev
