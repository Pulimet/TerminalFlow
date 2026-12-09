# What is Terminal Flow?
Terminal Flow is a VS Code extension that lets you save, organize, and execute shell commands and multi-step workflows without ever leaving your editor. Commands are stored as simple JSON files inside your project, so you can commit them to Git and share them with your entire team.

**Website:** [pulimet.github.io/TerminalFlow](https://pulimet.github.io/TerminalFlow/) (screenshots, feature tour and setup guide)



---

## ✨ Features

### 📂 Project and Personal Storage
Commands and flows live in `.terminal/commands.json` and `.terminal/flows.json` in your workspace (commit them and share with your team), or in `~/.terminal` for personal items. Switch with the **Workspace / Personal** toggle. JSON schemas give you validation and autocomplete when editing the files by hand.

### ⚡️ One-Click Execution with Live Status
Run any command from the sidebar. Each row shows the status of its last run (running, succeeded, failed with exit code, cancelled). Stop a running command or flow from the row, the History tab or the status bar.

### 🧭 Detected Project Commands
Terminal Flow finds commands your project already has and lists them read-only under **Detected in project**: `package.json` scripts (npm, pnpm, yarn, bun), Makefile targets, justfile recipes, Gradle wrapper tasks, Docker Compose and `.vscode/tasks.json`. Run them directly or save one to your workspace commands. Disable with `terminalFlow.detectCommands`.

### 📝 Typed Variables
Make commands reusable with variables. Values are shell-quoted by the extension and remembered per command.

| Syntax | Input |
|---|---|
| `$NAME` or `${NAME}` | Text; left blank, the shell resolves it from the environment |
| `${msg:text:default}` | Text with a default value |
| `${env:choice:dev\|prod}` | Drop-down of choices |
| `${branch:branch}` | Text with a Git branch picker |
| `${path:file}` | Text with a workspace file picker |

Flows do not prompt: their commands use the variable defaults (or the first choice), and plain `$VAR` passes through to the shell.

### 🔗 Flows
Chain commands into reproducible workflows (for example *Build, Test, Deploy*). Steps can be saved commands or inline steps: custom shell command, **sleep**, **echo** and **confirm before continuing**. With shell integration, a flow stops at the first failing step unless **Continue after a failed step** is on, and failed steps can be retried up to 5 times. Expand a flow to see a live step timeline, or start it from any step with **Run from here**.

### 📤 Export Flows as Scripts, Runbooks or CI
**Export Flow As...** turns a flow into a shell script, a Markdown runbook or a GitHub Actions workflow.

### 🕘 Run History
The **History** tab lists active runs and the last 50 runs with status, duration and exit code. Run any of them again with one click, or use **Terminal Flow: Run Last Again**.

### 📌 Pins, Tags and Smart Search
Pin favourites to the top of the list. Add tags and filter with `#tag`; search also matches titles, descriptions, command text and fuzzy titles.

### 🔐 Safety
- The UI is locked by default. Unlock it from the header to add, edit, delete, reorder or rename. Run and Copy always work.
- Mark a command as **dangerous** to require confirmation before it runs.
- Workspace commands only run in a trusted workspace; optionally confirm commands you did not create (`terminalFlow.requireApprovalForWorkspaceCommands`).
- Deleting a command used by a flow is blocked and the affected flows are listed.

### 🧰 Per-Command Options
Set a working directory and environment variables per command, and choose whether it runs in a new terminal.

### 🎨 Modern, Accessible UI
A sidebar built with VS Code codicons and theme colours. Full keyboard navigation, drag and drop reordering (when unlocked), collapsible categories with inline rename, and responsive layout for narrow sidebars.

### 📊 Status Bar and Notifications
A status bar item shows active runs and the last result; click it to stop or rerun. Get a notification when a long run finishes (`terminalFlow.notifyOnCompletion`: `off`, `long`, `always`).

### 💬 Copilot Chat
Ask `@terminalflow` in Copilot Chat: `/list` matching commands and flows, or `/run` the best match.

### 💾 Save Last Terminal Command
**Terminal Flow: Save Last Terminal Command** saves the last command you typed in a terminal (requires shell integration) as a workspace command.

### 🔄 Live Sync, Import, Export, Copy and Duplicate
JSON edits and UI changes stay in sync via file watchers. Export or import single items or whole collections (flows include the commands they use), copy any command or a whole flow as a script, and duplicate items as a starting point.

---

## 📦 Installation

### From VS Code Marketplace

**[Install Terminal Flow →](https://marketplace.visualstudio.com/items?itemName=AlexeyKorolev.terminal-flow)**

[![VS Code Marketplace Version](https://img.shields.io/visual-studio-marketplace/v/AlexeyKorolev.terminal-flow?label=VS%20Code%20Marketplace&logo=visualstudiocode)](https://marketplace.visualstudio.com/items?itemName=AlexeyKorolev.terminal-flow)
[![Installs](https://img.shields.io/visual-studio-marketplace/i/AlexeyKorolev.terminal-flow)](https://marketplace.visualstudio.com/items?itemName=AlexeyKorolev.terminal-flow)
[![Rating](https://img.shields.io/visual-studio-marketplace/r/AlexeyKorolev.terminal-flow)](https://marketplace.visualstudio.com/items?itemName=AlexeyKorolev.terminal-flow&ssr=false#review-details)

<a href="vscode:extension/AlexeyKorolev.terminal-flow">Install in VS Code</a>

Or manually:
1. Open VS Code.
2. Go to **Extensions** (`Ctrl+Shift+X` / `Cmd+Shift+X`).
3. Search for **"Terminal Flow"**.
4. Click **Install**.

### From JetBrains Marketplace (IntelliJ IDEA)

Terminal Flow 0.1.0 for IntelliJ IDEA is published.

**[Install Terminal Flow for IntelliJ →](https://plugins.jetbrains.com/plugin/37166-terminal-flow)**

<div id="jb-install"></div>

<script src="https://plugins.jetbrains.com/assets/scripts/mp-widget.js"></script>
<script>
  MarketplaceWidget.setupMarketplaceWidget('install', 37166, "#jb-install");
</script>

Or in the IDE: **Settings > Plugins > Marketplace**, search for **"Terminal Flow"** and click **Install**. It reads and writes the same `.terminal` files as the VS Code extension. See [intellij/README.md](intellij/README.md) for details and limitations.

---

## 🚀 Usage

1. Open the **Terminal Flow** icon in the Activity Bar.
2. Click the lock in the header to unlock editing, then **+** to add a command or flow.
3. Click ▶ on a row to run it. Fill in variable inputs first if the command has any.

### Keyboard shortcuts

| Key | Action |
|---|---|
| `Cmd+Alt+R` / `Ctrl+Alt+R` | Search and Run (Quick Pick) |
| `/` | Focus search |
| `Down` from search | Move to the first row |
| `Up` / `Down`, `Home` / `End` | Move between rows |
| `Enter` | Run the focused row |
| `F2` | Edit the focused row (unlocked) |
| `Delete` | Delete the focused row (unlocked) |
| `Alt+Up` / `Alt+Down` | Reorder the focused row (unlocked) |
| `Escape` | Clear search, or cancel a form |
| `Cmd+Enter` / `Ctrl+Enter` | Save a form |

Right-click a row for Run, Edit, Pin, Copy and Delete. The view title bar has Add, Lock, Import, Export, Collapse All and Show Run History.

### Settings

| Setting | Default | Description |
|---|---|---|
| `terminalFlow.printCommandTitle` | `true` | Echo the title before running a command |
| `terminalFlow.requireApprovalForWorkspaceCommands` | `false` | Confirm `.terminal` commands not created in this workspace before they run |
| `terminalFlow.newTerminalDelay` | `1500` | Fallback wait (ms) for a new terminal when shell integration is unavailable |
| `terminalFlow.detectCommands` | `true` | Show detected project commands |
| `terminalFlow.notifyOnCompletion` | `long` | Notify when runs finish |
| `terminalFlow.statusBar.enabled` | `true` | Show the status bar item |

---

## 📁 File Structure

Terminal Flow stores everything in a `.terminal` folder at your workspace root:

```
.terminal/
├── commands.json          # Your saved commands
├── flows.json             # Your saved workflows
├── commandCategories.json # Order of command categories
└── flowCategories.json    # Order of flow categories
```

Personal commands are stored in your home directory:
```
~/.terminal/
├── commands.json
├── flows.json
...
```

> **Tip**: Commit this folder to Git so your team shares the same commands and workflows.

---

## 🛠 Development

### Prerequisites
- Node.js 18+
- VS Code 1.80+

### Setup
```bash
git clone https://github.com/AlexeyKorolev/TerminalFlow.git
cd TerminalFlow
npm install
```

### Build
```bash
npm run compile
```

### Watch Mode
```bash
npm run watch
```

### Debug
Press `F5` in VS Code to launch the Extension Development Host.

---

## 📄 License

MIT © Alexey Korolev
