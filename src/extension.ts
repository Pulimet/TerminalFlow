import * as vscode from 'vscode';
import { DataManager } from './services/DataManager';
import { TerminalFlowProvider } from './providers/TerminalFlowProvider';
import { CommandRunner } from './services/CommandRunner';
import { TerminalService } from './services/TerminalService';
import { FlowRunner } from './services/FlowRunner';
import { TrustService } from './services/TrustService';
import { searchAndRun } from './utils/searchAndRun';
import { Variables } from './shared/types';
import { log } from './utils/logger';

/** Command arguments can come from other extensions or keybindings, so keep only string values. */
function sanitizeVariables(value: unknown): Variables | undefined {
    if (typeof value !== 'object' || value === null) return undefined;
    const out: Variables = {};
    for (const [k, v] of Object.entries(value)) if (/^\w{1,100}$/.test(k) && typeof v === 'string') out[k] = v;
    return out;
}

export function activate(context: vscode.ExtensionContext) {
    const rootPath = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
    if (!rootPath) { log.info('No workspace folder found, Terminal Flow disabled.'); return; }

    const dataManager = new DataManager(rootPath);
    const terminalService = new TerminalService();
    const trust = new TrustService(context.workspaceState);
    const commandRunner = new CommandRunner(dataManager, terminalService, trust);
    const flowRunner = new FlowRunner(dataManager, terminalService, commandRunner, trust);
    const provider = new TerminalFlowProvider(context, dataManager, trust);

    context.subscriptions.push(
        dataManager, terminalService, provider, { dispose: () => log.dispose() },
        vscode.window.registerWebviewViewProvider(TerminalFlowProvider.viewType, provider),
        vscode.commands.registerCommand('terminal-flow.searchAndRun', () => searchAndRun(dataManager, commandRunner, flowRunner)),
        vscode.commands.registerCommand('terminal-flow.runCommand', (id: string, variables?: unknown) => commandRunner.runCommand(id, sanitizeVariables(variables))),
        vscode.commands.registerCommand('terminal-flow.resolveCommandText', (id: string, variables?: unknown) => commandRunner.resolveText(id, sanitizeVariables(variables))),
        vscode.commands.registerCommand('terminal-flow.runFlow', (id: string, fromIndex?: number) => flowRunner.runFlow(id, fromIndex)),
        vscode.commands.registerCommand('terminal-flow.openSettings', () => vscode.commands.executeCommand('workbench.action.openSettings', '@ext:AlexeyKorolev.terminal-flow'))
    );

    log.info('Terminal Flow is active.');
}

export function deactivate() { }
