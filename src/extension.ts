import * as vscode from 'vscode';
import { DataManager } from './services/DataManager';
import { TerminalFlowProvider } from './providers/TerminalFlowProvider';
import { CommandRunner } from './services/CommandRunner';
import { TerminalService } from './services/TerminalService';
import { FlowRunner } from './services/FlowRunner';
import { TrustService } from './services/TrustService';
import { RunTracker } from './services/RunTracker';
import { DetectionService } from './services/DetectionService';
import { StatusBarController } from './services/StatusBar';
import { registerChatParticipant } from './services/ChatParticipant';
import { searchAndRun } from './utils/searchAndRun';
import { ExportFormat, exportFlow } from './utils/flowExport';
import { Command, RunRecord, Variables } from './shared/types';
import { log } from './utils/logger';

/** Command arguments can come from other extensions or keybindings, so keep only string values. */
function sanitizeVariables(value: unknown): Variables | undefined {
    if (typeof value !== 'object' || value === null) return undefined;
    const out: Variables = {};
    for (const [k, v] of Object.entries(value)) if (/^\w{1,100}$/.test(k) && typeof v === 'string') out[k] = v;
    return out;
}

interface RunArgs { id?: unknown; title?: unknown; variables?: unknown; fromIndex?: unknown; }
/** Context passed by `webview/context` menus from `data-vscode-context`. */
interface ItemContext { webviewItem?: string; itemId?: string; }

const asArgs = (arg: unknown): RunArgs => typeof arg === 'object' && arg !== null ? arg as RunArgs : { id: arg };
const str = (v: unknown) => typeof v === 'string' ? v : undefined;
const isFlowItem = (c: ItemContext) => !!c.webviewItem?.startsWith('flow');

export function activate(context: vscode.ExtensionContext) {
    const rootPath = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
    if (!rootPath) { log.info('No workspace folder found, Terminal Flow disabled.'); return; }

    const dataManager = new DataManager(rootPath);
    const terminalService = new TerminalService();
    const trust = new TrustService(context.workspaceState);
    const tracker = new RunTracker(context.workspaceState);
    const detection = new DetectionService(rootPath);
    const commandRunner = new CommandRunner(dataManager, terminalService, trust, tracker, id => detection.find(id), rootPath);
    const flowRunner = new FlowRunner(dataManager, terminalService, commandRunner, trust, tracker);
    const provider = new TerminalFlowProvider(context, dataManager, trust, { tracker, detection, rootPath });

    /** Accepts an id, or `{ id | title, variables }` so keybindings can refer to a command by title. */
    const runCommand = async (arg: unknown, variables?: unknown) => {
        const a = asArgs(arg);
        let id = str(a.id);
        if (!id && str(a.title)) id = (await dataManager.commandService.getCommands()).find(c => c.title === a.title)?.id;
        if (!id) { vscode.window.showErrorMessage('Terminal Flow: runCommand needs an id or title.'); return; }
        return commandRunner.runCommand(id, sanitizeVariables(variables ?? a.variables));
    };
    const runFlow = async (arg: unknown, fromIndex?: unknown, only?: unknown) => {
        const a = asArgs(arg);
        let id = str(a.id);
        if (!id && str(a.title)) id = (await dataManager.flowService.getFlows()).find(f => f.title === a.title)?.id;
        if (!id) { vscode.window.showErrorMessage('Terminal Flow: runFlow needs an id or title.'); return; }
        const from = fromIndex ?? a.fromIndex;
        return flowRunner.runFlow(id, typeof from === 'number' ? from : undefined, only === true);
    };
    const rerun = (r: RunRecord) => r.kind === 'command' ? commandRunner.runCommand(r.id, tracker.variablesFor(r.key)) : flowRunner.runFlow(r.id);
    const statusBar = new StatusBarController(tracker, rerun);

    const exportFlowAs = async (id?: string) => {
        const flows = await dataManager.flowService.getFlows();
        const flow = id ? flows.find(f => f.id === id) : (await vscode.window.showQuickPick(flows.map(f => ({ label: f.title, flow: f })), { placeHolder: 'Flow to export' }))?.flow;
        if (!flow) return;
        const format = await vscode.window.showQuickPick<vscode.QuickPickItem & { format: ExportFormat }>([
            { label: '$(terminal-bash) Shell script', format: 'shell' },
            { label: '$(markdown) Markdown runbook', format: 'markdown' },
            { label: '$(github-action) GitHub Actions workflow', format: 'github' }
        ], { placeHolder: `Export "${flow.title}" as...` });
        if (!format) return;
        const commands = new Map<string, Command>([...await dataManager.commandService.getCommands(), ...detection.commands].map(c => [c.id, c]));
        const { content, language } = exportFlow(format.format, flow, cid => commands.get(cid));
        await vscode.window.showTextDocument(await vscode.workspace.openTextDocument({ content, language }));
    };

    const saveLastTerminalCommand = async () => {
        const commandLine = await vscode.window.showInputBox({
            prompt: 'Command to save', value: terminalService.lastUserCommand,
            placeHolder: terminalService.lastUserCommand ? undefined : 'No command captured yet (needs shell integration); type one'
        });
        if (!commandLine?.trim()) return;
        const title = await vscode.window.showInputBox({ prompt: 'Title for the command', value: commandLine.trim().split(/\s+/).slice(0, 3).join(' ') });
        if (!title?.trim()) return;
        await provider.dispatch({ type: 'saveCommand', data: { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`, title: title.trim(), description: '', category: 'Saved', command: commandLine.trim(), source: 'workspace' } });
        vscode.window.setStatusBarMessage(`Terminal Flow: saved "${title.trim()}".`, 3000);
    };

    const itemCommand = (name: string, fn: (ctx: ItemContext) => unknown) =>
        vscode.commands.registerCommand(`terminal-flow.item.${name}`, (ctx: ItemContext) => { if (ctx?.itemId) return fn(ctx); });

    void vscode.commands.executeCommand('setContext', 'terminalFlow.locked', true);
    void detection.refresh();

    context.subscriptions.push(
        dataManager, terminalService, provider, tracker, detection, statusBar, { dispose: () => log.dispose() },
        vscode.window.registerWebviewViewProvider(TerminalFlowProvider.viewType, provider),
        vscode.commands.registerCommand('terminal-flow.searchAndRun', () => searchAndRun(dataManager, commandRunner, flowRunner, detection.commands, tracker.history)),
        vscode.commands.registerCommand('terminal-flow.runCommand', runCommand),
        vscode.commands.registerCommand('terminal-flow.resolveCommandText', (id: string, variables?: unknown) => commandRunner.resolveText(id, sanitizeVariables(variables))),
        vscode.commands.registerCommand('terminal-flow.runFlow', runFlow),
        vscode.commands.registerCommand('terminal-flow.openSettings', () => vscode.commands.executeCommand('workbench.action.openSettings', '@ext:AlexeyKorolev.terminal-flow')),
        vscode.commands.registerCommand('terminal-flow.add', () => provider.postHostAction({ action: 'add' })),
        vscode.commands.registerCommand('terminal-flow.lock', () => provider.postHostAction({ action: 'toggleLock' })),
        vscode.commands.registerCommand('terminal-flow.unlock', () => provider.postHostAction({ action: 'toggleLock' })),
        vscode.commands.registerCommand('terminal-flow.import', () => provider.postHostAction({ action: 'import' })),
        vscode.commands.registerCommand('terminal-flow.export', () => provider.postHostAction({ action: 'export' })),
        vscode.commands.registerCommand('terminal-flow.collapseAll', () => provider.postHostAction({ action: 'collapseAll' })),
        vscode.commands.registerCommand('terminal-flow.focusSearch', () => provider.postHostAction({ action: 'focusSearch' })),
        vscode.commands.registerCommand('terminal-flow.showHistory', () => provider.dispatch({ type: 'saveTab', tab: 'history' }).then(() => vscode.commands.executeCommand(`${TerminalFlowProvider.viewType}.focus`))),
        vscode.commands.registerCommand('terminal-flow.refreshDetected', () => detection.refresh()),
        vscode.commands.registerCommand('terminal-flow.saveLastTerminalCommand', saveLastTerminalCommand),
        vscode.commands.registerCommand('terminal-flow.exportFlowAs', (id?: unknown) => exportFlowAs(str(id) ?? str((id as ItemContext | undefined)?.itemId))),
        vscode.commands.registerCommand('terminal-flow.cancelRun', (key?: unknown) => {
            const k = str(key) ?? Object.keys(tracker.runs)[0];
            if (k) tracker.cancel(k);
        }),
        vscode.commands.registerCommand('terminal-flow.rerunLast', () => {
            const last = statusBar.lastRun;
            if (last) return rerun(last);
            return vscode.commands.executeCommand('terminal-flow.searchAndRun');
        }),
        itemCommand('run', c => isFlowItem(c) ? flowRunner.runFlow(c.itemId!) : commandRunner.runCommand(c.itemId!)),
        itemCommand('edit', c => provider.postHostAction({ action: 'edit', kind: isFlowItem(c) ? 'flow' : 'command', id: c.itemId! })),
        itemCommand('pin', c => provider.dispatch({ type: 'togglePin', key: `${isFlowItem(c) ? 'flow' : 'cmd'}:${c.itemId}` })),
        itemCommand('unpin', c => provider.dispatch({ type: 'togglePin', key: `${isFlowItem(c) ? 'flow' : 'cmd'}:${c.itemId}` })),
        itemCommand('copy', async c => {
            const text = isFlowItem(c) ? undefined : await commandRunner.resolveText(c.itemId!);
            if (text !== undefined) { await vscode.env.clipboard.writeText(text); vscode.window.setStatusBarMessage('Terminal Flow: command copied.', 2000); }
        }),
        itemCommand('delete', c => provider.dispatch(isFlowItem(c) ? { type: 'deleteFlow', id: c.itemId! } : { type: 'deleteCommand', id: c.itemId! })),
        itemCommand('saveDetected', c => provider.dispatch({ type: 'saveDetected', id: c.itemId! }))
    );
    const chat = registerChatParticipant(context, dataManager, detection);
    if (chat) context.subscriptions.push(chat);

    log.info('Terminal Flow is active.');
}

export function deactivate() { }
