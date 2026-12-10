import * as vscode from 'vscode';
import { DataManager } from '../services/DataManager';
import { TrustService } from '../services/TrustService';
import { ViewState } from './ViewState';
import { RunTracker } from '../services/RunTracker';
import { DetectionService } from '../services/DetectionService';
import { Command, Flow, HostMessage, WebviewMessage, WebviewMessageType } from '../shared/types';
import { pickValue } from '../utils/variablePrompt';
import { CONFIRM_PREFIX } from '../services/FlowRunner';
import { parseCommandsImport, parseFlowsImport, parseWebviewMessage } from '../shared/validate';
import { looksLikeSecret } from '../utils/shell';
import { log } from '../utils/logger';

export interface HandlerDeps {
    dataManager: DataManager;
    trust: TrustService;
    state: ViewState;
    refresh: () => void;
    tracker?: RunTracker;
    detection?: DetectionService;
    rootPath?: string;
    post?: (msg: HostMessage) => void;
}

const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

/** Asks the user for a flow step and returns its sequence id. */
export async function pickFlowStep(commands: Command[]): Promise<string | undefined> {
    type Item = vscode.QuickPickItem & { step?: string; special?: 'cmd' | 'sleep' | 'echo' | 'confirm' };
    const items: Item[] = [
        { label: 'Special steps', kind: vscode.QuickPickItemKind.Separator },
        { label: '$(terminal) Custom shell command', special: 'cmd' },
        { label: '$(watch) Sleep', special: 'sleep' },
        { label: '$(comment) Echo message', special: 'echo' },
        { label: '$(question) Confirm before continuing', special: 'confirm' },
        { label: 'Commands', kind: vscode.QuickPickItemKind.Separator },
        ...commands.map(c => ({ label: `$(play) ${c.title}`, description: c.category, detail: c.command, step: c.id }))
    ];
    const picked = await vscode.window.showQuickPick(items, { placeHolder: 'Add a step to the flow', matchOnDetail: true, matchOnDescription: true });
    if (!picked) return undefined;
    if (picked.step) return picked.step;
    switch (picked.special) {
        case 'cmd': { const v = await vscode.window.showInputBox({ prompt: 'Shell command' }); return v?.trim() ? `__cmd:${v.trim()}` : undefined; }
        case 'sleep': {
            const v = await vscode.window.showInputBox({ prompt: 'Sleep duration in milliseconds', value: '1000', validateInput: x => /^\d+$/.test(x) && +x > 0 ? undefined : 'Enter a positive number' });
            return v ? `__sleep:${v}` : undefined;
        }
        case 'echo': { const v = await vscode.window.showInputBox({ prompt: 'Message to print' }); return v ? `__echo:${v}` : undefined; }
        case 'confirm': { const v = await vscode.window.showInputBox({ prompt: 'Confirmation question', value: 'Continue?' }); return v !== undefined ? `${CONFIRM_PREFIX}${v}` : undefined; }
    }
    return undefined;
}

type Handlers = { [K in WebviewMessageType]: (msg: Extract<WebviewMessage, { type: K }>) => Promise<void> | void };

const JSON_FILTER = { JSON: ['json'] };
const flowCustomText = (f: Flow) => f.sequence.filter(s => s.startsWith('__cmd:')).join('\n');

async function readJsonFile(uri: vscode.Uri): Promise<unknown> {
    const bytes = await vscode.workspace.fs.readFile(uri);
    return JSON.parse(Buffer.from(bytes).toString('utf8'));
}

async function pickImportFile(): Promise<unknown | undefined> {
    const uri = await vscode.window.showOpenDialog({ filters: JSON_FILTER, canSelectMany: false });
    if (!uri?.[0]) return undefined;
    try { return await readJsonFile(uri[0]); } catch (error) {
        vscode.window.showErrorMessage(`Import failed: the file is not valid JSON (${(error as Error).message}).`);
        return undefined;
    }
}

async function confirmOverwrite(count: number): Promise<boolean> {
    if (count === 0) return true;
    return await vscode.window.showWarningMessage(
        `${count} imported item(s) have the same id as existing items and will overwrite them.`, { modal: true }, 'Overwrite'
    ) === 'Overwrite';
}

async function saveExport(data: unknown, saveLabel: string) {
    const uri = await vscode.window.showSaveDialog({ filters: JSON_FILTER, saveLabel });
    if (!uri) return;
    await vscode.workspace.fs.writeFile(uri, Buffer.from(JSON.stringify(data, null, 2)));
    vscode.window.setStatusBarMessage('Terminal Flow: exported successfully.', 3000);
}

export function createHandlers({ dataManager, trust, state, refresh, tracker, detection, rootPath = '', post = () => undefined }: HandlerDeps): Handlers {
    const { commandService, flowService } = dataManager;
    const inScope = <T extends { source?: string }>(items: T[], ids?: string[]) =>
        ids ? items.filter(i => ids.includes((i as unknown as { id: string }).id)) : items.filter(i => (i.source || 'workspace') === state.scope);
    const confirmDelete = async (what: string) =>
        await vscode.window.showWarningMessage(`Are you sure you want to delete this ${what}?`, { modal: true }, 'Delete') === 'Delete';

    return {
        runCommand: m => { vscode.commands.executeCommand('terminal-flow.runCommand', m.id, m.variables); },
        runFlow: m => { vscode.commands.executeCommand('terminal-flow.runFlow', m.id, m.fromIndex, m.only); },
        copyToClipboard: async m => {
            await vscode.env.clipboard.writeText(m.text);
            vscode.window.setStatusBarMessage('Terminal Flow: copied to clipboard.', 2000);
        },
        copyCommand: async m => {
            const text = await vscode.commands.executeCommand<string | undefined>('terminal-flow.resolveCommandText', m.id, m.variables);
            if (text === undefined) return;
            await vscode.env.clipboard.writeText(text);
            vscode.window.setStatusBarMessage('Terminal Flow: command copied to clipboard.', 2000);
        },
        saveCommand: async m => {
            await trust.approve([{ key: `cmd:${m.data.id}`, label: m.data.title, text: m.data.command }]);
            await commandService.saveCommand(m.data);
            if (looksLikeSecret(m.data.command)) {
                vscode.window.showWarningMessage('This command appears to contain a secret. Commands are stored as plain text; prefer environment variables.');
            }
        },
        deleteCommand: async m => {
            const usingFlows = (await flowService.getFlows()).filter(f => f.sequence.includes(m.id));
            if (usingFlows.length > 0) {
                vscode.window.showErrorMessage(`Cannot delete: command is used in flows: ${usingFlows.map(f => `"${f.title}"`).join(', ')}`);
                return;
            }
            if (await confirmDelete('command')) await commandService.deleteCommand(m.id);
        },
        saveFlow: async m => {
            await trust.approve([{ key: `flow:${m.data.id}`, label: m.data.title, text: flowCustomText(m.data) }]);
            await flowService.saveFlow(m.data);
        },
        deleteFlow: async m => { if (await confirmDelete('flow')) await flowService.deleteFlow(m.id); },
        reorderCommands: m => commandService.setCommands(m.data),
        reorderFlows: m => flowService.setFlows(m.data),
        saveCommandCategoryOrder: m => commandService.saveCategoryOrder(m.data, state.scope),
        saveFlowCategoryOrder: m => flowService.saveCategoryOrder(m.data, state.scope),
        renameCommandCategory: m => commandService.renameCategory(m.oldName, m.newName, state.scope),
        renameFlowCategory: m => flowService.renameCategory(m.oldName, m.newName, state.scope),
        moveCommand: m => commandService.moveCommand(m.id, m.targetSource),
        moveFlow: m => flowService.moveFlow(m.id, m.targetSource),
        saveScope: async m => { await state.setScope(m.scope); refresh(); },
        saveTab: async m => { await state.setTab(m.tab); refresh(); },
        refresh: () => refresh(),
        setLocked: m => { vscode.commands.executeCommand('setContext', 'terminalFlow.locked', m.locked); },
        togglePin: async m => { await state.togglePin(m.key); refresh(); },
        cancelRun: m => { tracker?.cancel(m.key); },
        clearHistory: async () => { await tracker?.clearHistory(); },
        pickVariable: async m => post({ type: 'pickResult', requestId: m.requestId, value: await pickValue(m.kind, m.name, rootPath) }),
        pickFlowStep: async m => post({ type: 'pickResult', requestId: m.requestId, value: await pickFlowStep(await commandService.getCommands()) }),
        exportFlowAs: m => { vscode.commands.executeCommand('terminal-flow.exportFlowAs', m.id); },
        refreshDetected: async () => { await detection?.refresh(); },
        saveDetected: async m => {
            const found = detection?.find(m.id);
            if (!found) { vscode.window.showErrorMessage('Detected command not found.'); return; }
            const command: Command = { id: newId(), title: found.title, description: found.description, category: found.category, command: found.command, source: 'workspace' };
            await trust.approve([{ key: `cmd:${command.id}`, label: command.title, text: command.command }]);
            await commandService.saveCommand(command);
            vscode.window.setStatusBarMessage(`Terminal Flow: saved "${command.title}" to workspace commands.`, 3000);
        },
        exportCommands: async m => saveExport(inScope(await commandService.getCommands(), m.ids), 'Export Commands'),
        exportFlows: async m => {
            const flows = inScope(await flowService.getFlows(), m.ids);
            const commands = await commandService.getCommandsByIds(dataManager.getDependentCommandIds(flows));
            await saveExport({ flows, commands }, 'Export Flows');
        },
        importCommands: async () => {
            const json = await pickImportFile();
            if (json === undefined) return;
            const commands = parseCommandsImport(json);
            if (!commands) { vscode.window.showErrorMessage('Import failed: the file does not contain valid commands.'); return; }
            const existing = new Set((await commandService.getCommands()).map(c => c.id));
            if (!await confirmOverwrite(commands.filter(c => existing.has(c.id)).length)) return;
            await commandService.importCommands(commands);
            vscode.window.showInformationMessage(`Imported ${commands.length} command(s). Workspace commands ask for approval on first run.`);
        },
        importFlows: async () => {
            const json = await pickImportFile();
            if (json === undefined) return;
            const parsed = parseFlowsImport(json);
            if (!parsed) { vscode.window.showErrorMessage('Import failed: the file does not contain valid flows.'); return; }
            const [cmds, flows] = await Promise.all([commandService.getCommands(), flowService.getFlows()]);
            const cmdIds = new Set(cmds.map(c => c.id)), flowIds = new Set(flows.map(f => f.id));
            const collisions = parsed.commands.filter((c: Command) => cmdIds.has(c.id)).length + parsed.flows.filter((f: Flow) => flowIds.has(f.id)).length;
            if (!await confirmOverwrite(collisions)) return;
            if (parsed.flows.length) await flowService.importFlows(parsed.flows);
            if (parsed.commands.length) await commandService.importCommands(parsed.commands);
            vscode.window.showInformationMessage('Imported successfully. Workspace commands ask for approval on first run.');
        }
    };
}

/** Validates a raw webview message and dispatches it to its handler. */
export async function handleWebviewMessage(raw: unknown, handlers: Handlers) {
    const msg = parseWebviewMessage(raw);
    if (!msg) { log.error('Ignored malformed message from the webview.'); return; }
    try {
        await (handlers[msg.type] as (m: WebviewMessage) => Promise<void> | void)(msg);
    } catch (error) {
        log.error(`Failed to handle "${msg.type}": ${error}`, true);
    }
}
