import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'fs/promises';
import * as os from 'os';
import * as path from 'path';
import * as vscode from 'vscode';
import { mock, commands as mockCommands, EventEmitter } from './mocks/vscode';
import { DataManager } from '../services/DataManager';
import { TrustService } from '../services/TrustService';
import { ViewState } from '../providers/ViewState';
import { createHandlers, handleWebviewMessage } from '../providers/messageHandler';
import { TerminalFlowProvider } from '../providers/TerminalFlowProvider';
import { activate, deactivate } from '../extension';
import { Command, Flow } from '../shared/types';

const memento = () => {
    const data = new Map<string, unknown>();
    return {
        get: <T>(k: string, d?: T) => (data.has(k) ? data.get(k) as T : d),
        update: async (k: string, v: unknown) => { data.set(k, v); }
    } as unknown as vscode.Memento;
};
const c = (id: string, extra: Partial<Command> = {}): Command => ({ id, title: id, description: '', category: '', command: `echo ${id}`, ...extra });
const f = (id: string, sequence: string[], extra: Partial<Flow> = {}): Flow => ({ id, title: id, description: '', category: '', sequence, ...extra });
const wait = (ms = 120) => new Promise(r => setTimeout(r, ms));

async function setup() {
    mock.reset();
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'tf-root-'));
    process.env.HOME = await fs.mkdtemp(path.join(os.tmpdir(), 'tf-home-'));
    const dataManager = new DataManager(root);
    const trust = new TrustService(memento());
    const state = new ViewState(memento());
    let refreshed = 0;
    const handlers = createHandlers({ dataManager, trust, state, refresh: () => { refreshed++; } });
    return { dataManager, trust, state, handlers, refreshed: () => refreshed };
}
const send = (h: ReturnType<typeof createHandlers>, msg: unknown) => handleWebviewMessage(msg, h);
const json = (v: unknown) => new TextEncoder().encode(JSON.stringify(v));

test('handleWebviewMessage ignores malformed messages and reports handler failures', async () => {
    const { handlers } = await setup();
    await send(handlers, { type: 'bogus' });
    assert.ok(mock.channel.lines.some(l => l.includes('malformed')));
    const failing = { ...handlers, refresh: () => { throw new Error('boom'); } };
    await handleWebviewMessage({ type: 'refresh' }, failing);
    assert.match(mock.errors[0], /Failed to handle "refresh"/);
});

test('run, copy and clipboard messages go through vscode APIs', async () => {
    const { handlers, refreshed } = await setup();
    await send(handlers, { type: 'runCommand', id: 'a', variables: { X: '1' } });
    await send(handlers, { type: 'runFlow', id: 'f', fromIndex: 1 });
    assert.deepEqual(mock.executed.map(e => e.command), ['terminal-flow.runCommand', 'terminal-flow.runFlow']);
    assert.deepEqual(mock.executed[0].args, ['a', { X: '1' }]);

    await send(handlers, { type: 'copyToClipboard', text: 'hello' });
    assert.equal(mock.clipboard, 'hello');
    assert.match(mock.statusBar[0], /copied/);

    mock.executeResults['terminal-flow.resolveCommandText'] = undefined;
    await send(handlers, { type: 'copyCommand', id: 'a' });
    assert.equal(mock.clipboard, 'hello');
    mock.executeResults['terminal-flow.resolveCommandText'] = 'resolved';
    await send(handlers, { type: 'copyCommand', id: 'a' });
    assert.equal(mock.clipboard, 'resolved');

    await send(handlers, { type: 'refresh' });
    assert.equal(refreshed(), 1);
});

test('saveCommand approves content, persists and warns about secrets', async () => {
    const { handlers, dataManager } = await setup();
    await send(handlers, { type: 'saveCommand', data: c('a') });
    assert.equal(mock.warnings.length, 0);
    await send(handlers, { type: 'saveCommand', data: c('s', { command: 'curl -H "token=abcdef123"' }) });
    assert.match(mock.warnings[0], /secret/);
    assert.equal((await dataManager.commandService.getCommands()).length, 2);
});

test('deleteCommand blocks when used by a flow, requires confirmation otherwise', async () => {
    const { handlers, dataManager } = await setup();
    await dataManager.commandService.saveCommand(c('a'));
    await dataManager.commandService.saveCommand(c('b'));
    await dataManager.flowService.saveFlow(f('x', ['a']));
    await send(handlers, { type: 'deleteCommand', id: 'a' });
    assert.match(mock.errors[0], /used in flows: "x"/);
    await send(handlers, { type: 'deleteCommand', id: 'b' });
    assert.equal((await dataManager.commandService.getCommands()).length, 2);
    mock.warningChoice = 'Delete';
    await send(handlers, { type: 'deleteCommand', id: 'b' });
    assert.equal((await dataManager.commandService.getCommands()).length, 1);
});

test('flow save, delete, reorder, move and category messages update storage', async () => {
    const { handlers, dataManager, state } = await setup();
    await send(handlers, { type: 'saveFlow', data: f('x', ['__cmd:ls'], { category: 'K' }) });
    await send(handlers, { type: 'saveFlow', data: f('y', [], { category: 'K' }) });
    await send(handlers, { type: 'reorderFlows', data: [f('y', [], { source: 'workspace', category: 'K' }), f('x', ['__cmd:ls'], { source: 'workspace', category: 'K' })] });
    assert.deepEqual((await dataManager.flowService.getFlows()).map(x => x.id), ['y', 'x']);
    await send(handlers, { type: 'saveFlowCategoryOrder', data: ['K'] });
    assert.deepEqual(await dataManager.flowService.getCategoryOrder(), ['K']);
    await send(handlers, { type: 'renameFlowCategory', oldName: 'K', newName: 'L' });
    assert.equal((await dataManager.flowService.getFlows())[0].category, 'L');
    await send(handlers, { type: 'moveFlow', id: 'x', targetSource: 'user' });
    assert.equal((await dataManager.flowService.getFlows()).find(x => x.id === 'x')?.source, 'user');
    await send(handlers, { type: 'deleteFlow', id: 'y' });
    assert.equal((await dataManager.flowService.getFlows()).length, 2);
    mock.warningChoice = 'Delete';
    await send(handlers, { type: 'deleteFlow', id: 'y' });
    assert.equal((await dataManager.flowService.getFlows()).length, 1);
    assert.equal(state.scope, 'workspace');
});

test('command reorder, category and move messages respect the selected scope', async () => {
    const { handlers, dataManager } = await setup();
    await send(handlers, { type: 'saveCommand', data: c('a', { category: 'A' }) });
    await send(handlers, { type: 'reorderCommands', data: [c('a', { category: 'A', source: 'workspace' }), c('b', { category: 'B', source: 'user' })] });
    await send(handlers, { type: 'saveScope', scope: 'user' });
    await send(handlers, { type: 'saveCommandCategoryOrder', data: ['B'] });
    assert.deepEqual(await dataManager.commandService.getCategoryOrder('user'), ['B']);
    await send(handlers, { type: 'renameCommandCategory', oldName: 'B', newName: 'C' });
    assert.equal((await dataManager.commandService.getCommands()).find(x => x.id === 'b')?.category, 'C');
    await send(handlers, { type: 'moveCommand', id: 'b', targetSource: 'workspace' });
    assert.equal((await dataManager.commandService.getCommands()).find(x => x.id === 'b')?.source, 'workspace');
});

test('saveScope and saveTab persist state and refresh', async () => {
    const { handlers, state, refreshed } = await setup();
    await send(handlers, { type: 'saveScope', scope: 'user' });
    await send(handlers, { type: 'saveTab', tab: 'flows' });
    assert.equal(state.scope, 'user');
    assert.equal(state.tab, 'flows');
    assert.equal(refreshed(), 2);
});

test('exportCommands filters by scope or ids and honours cancelled dialogs', async () => {
    const { handlers, dataManager } = await setup();
    await dataManager.commandService.setCommands([c('a', { source: 'workspace' }), c('b', { source: 'user' })]);
    await send(handlers, { type: 'exportCommands' });
    assert.equal(mock.written.length, 0);

    const uri = { path: '/out.json' };
    mock.saveDialogResult = uri;
    await send(handlers, { type: 'exportCommands' });
    assert.deepEqual(JSON.parse(Buffer.from(mock.written[0].data).toString()).map((x: Command) => x.id), ['a']);
    assert.match(mock.statusBar[0], /exported/);
    await send(handlers, { type: 'exportCommands', ids: ['b'] });
    assert.deepEqual(JSON.parse(Buffer.from(mock.written[1].data).toString()).map((x: Command) => x.id), ['b']);
});

test('exportFlows bundles dependent commands', async () => {
    const { handlers, dataManager } = await setup();
    await dataManager.commandService.saveCommand(c('a'));
    await dataManager.commandService.saveCommand(c('unused'));
    await dataManager.flowService.saveFlow(f('x', ['a', '__sleep:10']));
    mock.saveDialogResult = { path: '/out.json' };
    await send(handlers, { type: 'exportFlows' });
    const out = JSON.parse(Buffer.from(mock.written[0].data).toString());
    assert.deepEqual(out.flows.map((x: Flow) => x.id), ['x']);
    assert.deepEqual(out.commands.map((x: Command) => x.id), ['a']);
});

test('importCommands handles cancel, invalid JSON, invalid content, overwrite and success', async () => {
    const { handlers, dataManager } = await setup();
    await send(handlers, { type: 'importCommands' });
    assert.equal(mock.infos.length + mock.errors.length, 0);

    const uri = { path: '/in.json' };
    mock.openDialogResult = [uri];
    await send(handlers, { type: 'importCommands' });
    assert.match(mock.errors[0], /not valid JSON/);

    mock.fileContents.set(uri, json({ nope: true }));
    await send(handlers, { type: 'importCommands' });
    assert.match(mock.errors[1], /valid commands/);

    mock.fileContents.set(uri, json([c('a')]));
    await send(handlers, { type: 'importCommands' });
    assert.match(mock.infos[0], /Imported 1/);
    assert.equal((await dataManager.commandService.getCommands()).length, 1);

    await send(handlers, { type: 'importCommands' });
    assert.match(mock.warnings[0], /overwrite/);
    assert.equal(mock.infos.length, 1);
    mock.warningChoice = 'Overwrite';
    await send(handlers, { type: 'importCommands' });
    assert.equal(mock.infos.length, 2);
});

test('importFlows handles invalid content, collisions and success', async () => {
    const { handlers, dataManager } = await setup();
    const uri = { path: '/in.json' };
    mock.openDialogResult = [uri];
    mock.fileContents.set(uri, json('x'));
    await send(handlers, { type: 'importFlows' });
    assert.match(mock.errors[0], /valid flows/);

    mock.fileContents.set(uri, json({ flows: [f('x', ['a'])], commands: [c('a')] }));
    await send(handlers, { type: 'importFlows' });
    assert.match(mock.infos[0], /Imported successfully/);
    assert.equal((await dataManager.flowService.getFlows()).length, 1);
    assert.equal((await dataManager.commandService.getCommands()).length, 1);

    await send(handlers, { type: 'importFlows' });
    assert.match(mock.warnings[0], /2 imported/);
    assert.equal(mock.infos.length, 1);

    mock.fileContents.set(uri, json({}));
    await send(handlers, { type: 'importFlows' });
    assert.equal(mock.infos.length, 2);
});

test('TerminalFlowProvider renders html, pushes data and reacts to visibility', async () => {
    mock.reset();
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'tf-root-'));
    process.env.HOME = await fs.mkdtemp(path.join(os.tmpdir(), 'tf-home-'));
    const dm = new DataManager(root);
    await dm.commandService.saveCommand(c('a'));
    const posted: any[] = [];
    const recv = new EventEmitter<unknown>(), vis = new EventEmitter<void>(), disp = new EventEmitter<void>();
    const view: any = {
        visible: true,
        webview: {
            options: undefined, html: '', cspSource: 'csp-src',
            asWebviewUri: (u: { path: string }) => u.path,
            postMessage: (m: unknown) => { posted.push(m); },
            onDidReceiveMessage: recv.event
        },
        onDidChangeVisibility: vis.event, onDidDispose: disp.event
    };
    const ctx = { workspaceState: memento(), extensionUri: { path: '/ext' } } as unknown as vscode.ExtensionContext;
    const provider = new TerminalFlowProvider(ctx, dm, new TrustService(memento()));
    provider.resolveWebviewView(view);
    await wait(20);
    assert.equal(posted.length, 1);
    assert.equal(posted[0].type, 'updateData');
    assert.equal(posted[0].commands.length, 1);
    assert.match(view.webview.html, /script-src 'nonce-[^']+'/);
    assert.match(view.webview.html, /\/ext\/dist\/webview\.js/);
    assert.equal(view.webview.options.enableScripts, true);

    recv.fire({ type: 'saveTab', tab: 'flows' });
    await wait(30);
    assert.equal(posted[posted.length - 1].tab, 'flows');

    const before = posted.length;
    view.visible = false;
    vis.fire(undefined);
    await wait(20);
    assert.equal(posted.length, before);
    view.visible = true;
    vis.fire(undefined);
    await wait(20);
    assert.ok(posted.length > before);

    const afterVisible = posted.length;
    await dm.commandService.saveCommand(c('b'));
    await wait(200);
    assert.ok(posted.length > afterVisible);

    disp.fire(undefined);
    const count = posted.length;
    await dm.commandService.saveCommand(c('z'));
    await wait(200);
    assert.equal(posted.length, count);

    provider.resolveWebviewView(view);
    provider.dispose();
    dm.dispose();
});

test('extension activate registers commands and sanitizes variables; no workspace disables it', async () => {
    mock.reset();
    (vscode.workspace as any).workspaceFolders = undefined;
    const subs: { dispose(): void }[] = [];
    const ctx = { subscriptions: subs, workspaceState: memento(), extensionUri: { path: '/ext' } } as unknown as vscode.ExtensionContext;
    activate(ctx);
    assert.equal(subs.length, 0);
    assert.ok(mock.channel.lines.some(l => l.includes('disabled')));

    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'tf-root-'));
    process.env.HOME = await fs.mkdtemp(path.join(os.tmpdir(), 'tf-home-'));
    (vscode.workspace as any).workspaceFolders = [{ uri: { fsPath: root } }];
    mockCommands.registered.clear();
    activate(ctx);
    assert.ok(subs.length > 0);
    for (const id of ['searchAndRun', 'runCommand', 'resolveCommandText', 'runFlow', 'openSettings']) {
        assert.ok(mockCommands.registered.has(`terminal-flow.${id}`), id);
    }

    mock.config = { newTerminalDelay: 0 };
    const reg = mockCommands.registered;
    await (reg.get('terminal-flow.runCommand')!('missing', { OK: 'v', 'bad name': 'x', NUM: 5 }));
    assert.match(mock.errors[0], /Command not found/);
    assert.equal(await reg.get('terminal-flow.resolveCommandText')!('missing', 'not-an-object'), undefined);
    await reg.get('terminal-flow.runFlow')!('missing', 0);
    assert.match(mock.errors[2], /Flow not found/);
    mock.infos = [];
    await reg.get('terminal-flow.searchAndRun')!();
    assert.match(mock.infos[0], /No Terminal Flow/);
    await reg.get('terminal-flow.openSettings')!();
    assert.equal(mock.executed[mock.executed.length - 1].command, 'workbench.action.openSettings');

    subs.forEach(s => s.dispose());
    assert.equal(mock.channel.disposed, true);
    deactivate();
    (vscode.workspace as any).workspaceFolders = undefined;
});
