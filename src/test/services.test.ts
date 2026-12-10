import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'fs/promises';
import * as os from 'os';
import * as path from 'path';
import * as vscode from 'vscode';
import { mock, FakeTerminal, EventEmitter, fireTerminalClosed } from './mocks/vscode';
import { DataManager } from '../services/DataManager';
import { TerminalService } from '../services/TerminalService';
import { TrustService } from '../services/TrustService';
import { CommandRunner } from '../services/CommandRunner';
import { FlowRunner } from '../services/FlowRunner';
import { ViewState } from '../providers/ViewState';
import { searchAndRun } from '../utils/searchAndRun';
import { Command, Flow } from '../shared/types';

const memento = () => {
    const data = new Map<string, unknown>();
    return {
        data,
        get: <T>(k: string, d?: T) => (data.has(k) ? data.get(k) as T : d),
        update: async (k: string, v: unknown) => { data.set(k, v); }
    } as unknown as vscode.Memento & { data: Map<string, unknown> };
};

async function setup() {
    mock.reset();
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'tf-root-'));
    process.env.HOME = await fs.mkdtemp(path.join(os.tmpdir(), 'tf-home-'));
    const dm = new DataManager(root);
    const terminal = new TerminalService();
    const trust = new TrustService(memento());
    const runner = new CommandRunner(dm, terminal, trust);
    const flows = new FlowRunner(dm, terminal, runner, trust);
    mock.config = { newTerminalDelay: 0 };
    return { dm, terminal, trust, runner, flows };
}
const c = (id: string, extra: Partial<Command> = {}): Command => ({ id, title: `T-${id}`, description: '', category: '', command: `echo ${id}`, ...extra });
const f = (id: string, sequence: string[], extra: Partial<Flow> = {}): Flow => ({ id, title: `F-${id}`, description: '', category: '', sequence, ...extra });

test('ViewState reads defaults and persists changes', async () => {
    const m = memento();
    const s = new ViewState(m);
    assert.equal(s.scope, 'workspace');
    assert.equal(s.tab, 'commands');
    await s.setScope('user');
    await s.setTab('flows');
    const s2 = new ViewState(m);
    assert.equal(s2.scope, 'user');
    assert.equal(s2.tab, 'flows');
});

test('TrustService approves, detects modified content and handles untrusted workspace', async () => {
    mock.reset();
    mock.config = { requireApprovalForWorkspaceCommands: true };
    const m = memento();
    const t = new TrustService(m);
    const item = { key: 'cmd:a', label: 'A', text: 'ls', source: 'workspace' as const };

    assert.equal(await t.ensure([{ ...item, source: 'user' }]), true);
    assert.equal(await t.ensure([]), true);
    await t.approve([]);
    assert.equal(m.data.size, 0);

    workspaceTrusted(false);
    assert.equal(await t.ensure([item]), false);
    assert.equal(mock.errors.length, 1);
    workspaceTrusted(true);

    mock.warningChoice = undefined;
    assert.equal(await t.ensure([item]), false);
    mock.warningChoice = 'Run and Trust';
    assert.equal(await t.ensure([item]), true);
    mock.warnings = [];
    assert.equal(await t.ensure([item]), true);
    assert.equal(mock.warnings.length, 0);
    assert.equal(await t.ensure([{ ...item, text: 'rm -rf /' }]), true);
    assert.equal(mock.warnings.length, 1);
});

test('TrustService skips the approval prompt unless the setting is enabled', async () => {
    mock.reset();
    const t = new TrustService(memento());
    assert.equal(await t.ensure([{ key: 'k', label: 'L', text: 'ls' }]), true);
    assert.equal(mock.warnings.length, 0);
});

function workspaceTrusted(v: boolean) { (vscode.workspace as { isTrusted: boolean }).isTrusted = v; }

test('TrustService truncates long previews and lists at most five items', async () => {
    mock.reset();
    mock.config = { requireApprovalForWorkspaceCommands: true };
    const t = new TrustService(memento());
    const items = Array.from({ length: 7 }, (_, i) => ({ key: `k${i}`, label: `L${i}`, text: 'x'.repeat(200) }));
    mock.warningChoice = 'Run and Trust';
    assert.equal(await t.ensure(items), true);
    const detail = mock.warningOptions!.detail!;
    assert.match(detail, /\.\.\.and 2 more/);
    assert.match(detail, /x{120}\.\.\./);
    assert.equal(detail.split('\n').length, 6);
});

test('TerminalService reuses live terminals, recreates exited ones and cleans up on close', () => {
    mock.reset();
    const ts = new TerminalService();
    const first = ts.getTerminal();
    assert.equal(first.isNew, true);
    assert.equal(ts.getTerminal().isNew, false);
    (first.terminal as unknown as FakeTerminal).exitStatus = { code: 0 };
    const second = ts.getTerminal();
    assert.equal(second.isNew, true);
    fireTerminalClosed(second.terminal as unknown as FakeTerminal);
    assert.equal(ts.getTerminal().isNew, true);
    assert.equal(ts.createNewTerminal('x').name, 'x');
    ts.send(second.terminal, 'ls');
    assert.deepEqual((second.terminal as unknown as FakeTerminal).sent, ['ls']);
    ts.dispose();
    assert.equal(mock.terminals[2].disposed, true);
});

test('TerminalService.shell follows the configured shell', () => {
    mock.reset();
    const ts = new TerminalService();
    assert.equal(ts.shell, 'posix');
    (vscode.env as { shell: string }).shell = 'C:\\pwsh.exe';
    assert.equal(ts.shell, 'powershell');
});

test('waitUntilReady returns immediately with integration or no delay, otherwise waits for event or timeout', async () => {
    mock.reset();
    const ts = new TerminalService();
    const t = new FakeTerminal('t');
    mock.config = { newTerminalDelay: 0 };
    await ts.waitUntilReady(t as unknown as vscode.Terminal);
    mock.config = { newTerminalDelay: 20 };
    t.shellIntegration = { executeCommand: () => ({}) };
    await ts.waitUntilReady(t as unknown as vscode.Terminal);
    t.shellIntegration = undefined;

    const start = Date.now();
    await ts.waitUntilReady(t as unknown as vscode.Terminal);
    assert.ok(Date.now() - start >= 15);

    const em = new EventEmitter<{ terminal: unknown }>();
    (vscode.window as any).onDidChangeTerminalShellIntegration = em.event;
    mock.config = { newTerminalDelay: 5000 };
    const p = ts.waitUntilReady(t as unknown as vscode.Terminal);
    em.fire({ terminal: {} });
    em.fire({ terminal: t });
    await p;
});

test('TerminalService.runSequence chains without shell integration and handles empty input', async () => {
    mock.reset();
    const ts = new TerminalService();
    const t = new FakeTerminal('t');
    assert.equal(await ts.runSequence(t as unknown as vscode.Terminal, [], ' && '), true);
    assert.equal(await ts.runSequence(t as unknown as vscode.Terminal, ['a', 'b'], ' && '), true);
    assert.deepEqual(t.sent, ['a && b']);
});

test('TerminalService.runSequence stops on failure, continues on success, and ends when terminal closes', async () => {
    mock.reset();
    const ts = new TerminalService();
    const end = new EventEmitter<{ execution: object; exitCode: number | undefined }>();
    (vscode.window as any).onDidEndTerminalShellExecution = end.event;
    const t = new FakeTerminal('t');
    const run: string[] = [];
    const exits: Record<string, number | undefined> = { ok: 0, bad: 2, unknown: undefined };
    t.shellIntegration = {
        executeCommand: (cmd: string) => {
            const execution = {};
            run.push(cmd);
            setTimeout(() => {
                end.fire({ execution: {}, exitCode: 99 });
                end.fire({ execution, exitCode: exits[cmd] });
            }, 1);
            return execution;
        }
    };
    assert.equal(await ts.runSequence(t as unknown as vscode.Terminal, ['ok', 'unknown'], ' && '), true);
    assert.equal(await ts.runSequence(t as unknown as vscode.Terminal, ['bad', 'ok'], ' && '), false);
    assert.deepEqual(run, ['ok', 'unknown', 'bad']);
    assert.match(mock.warnings[0], /exit code 2/);

    t.shellIntegration = { executeCommand: () => { setTimeout(() => { fireTerminalClosed(new FakeTerminal('other')); fireTerminalClosed(t); }, 1); return {}; } };
    assert.equal(await ts.runSequence(t as unknown as vscode.Terminal, ['x'], ' && '), true);
});

test('DataManager looks up items, collects dependencies and debounces change events', async () => {
    const { dm } = await setup();
    await dm.commandService.saveCommand(c('a'));
    await dm.flowService.saveFlow(f('x', ['a', '__sleep:100', 'b', 'a']));
    assert.equal((await dm.getCommand('a'))?.id, 'a');
    assert.equal(await dm.getCommand('nope'), undefined);
    assert.equal((await dm.getFlow('x'))?.id, 'x');
    assert.equal(await dm.getFlow('nope'), undefined);
    assert.deepEqual(dm.getDependentCommandIds([(await dm.getFlow('x'))!]).sort(), ['a', 'b']);

    let fired = 0;
    dm.onDidChangeData(() => fired++);
    mock.watchers.forEach(w => { w.fire.change(); w.fire.create(); w.fire.delete(); });
    await new Promise(r => setTimeout(r, 150));
    assert.equal(fired, 1);
    await dm.commandService.saveCommand(c('z'));
    await new Promise(r => setTimeout(r, 150));
    assert.equal(fired, 2);

    mock.watchers[0].fire.change();
    dm.dispose();
    assert.ok(mock.watchers.every(w => w.disposed));
    await new Promise(r => setTimeout(r, 120));
    assert.equal(fired, 2);
});

test('CommandRunner.runCommand reports missing commands and trust refusal', async () => {
    const { runner } = await setup();
    await runner.runCommand('nope');
    assert.match(mock.errors[0], /Command not found/);
    assert.equal(await runner.resolveText('nope'), undefined);
    assert.equal(mock.errors.length, 2);
});

test('CommandRunner.runCommand does nothing when workspace command is not approved', async () => {
    const { dm, runner } = await setup();
    await dm.commandService.saveCommand(c('a'));
    mock.config = { newTerminalDelay: 0, requireApprovalForWorkspaceCommands: true };
    mock.warningChoice = undefined;
    await runner.runCommand('a');
    assert.equal(mock.terminals.length, 0);
});

test('CommandRunner.runCommand sends command with or without title and honours new terminal', async () => {
    const { dm, runner } = await setup();
    await dm.commandService.saveCommand(c('a', { command: 'echo $X' }));
    mock.warningChoice = 'Run and Trust';
    await runner.runCommand('a', { X: 'hi' });
    assert.equal(mock.terminals.length, 1);
    assert.equal(mock.terminals[0].shown, true);
    assert.match(mock.terminals[0].sent[0], /^printf .*Running: T-a.* && echo hi$/);

    mock.config = { newTerminalDelay: 0, printCommandTitle: false };
    await runner.runCommand('a', { X: 'yo' });
    assert.equal(mock.terminals.length, 1);
    assert.equal(mock.terminals[0].sent[1], 'echo yo');

    await dm.commandService.saveCommand(c('n', { runInNewTerminal: true }));
    await runner.runCommand('n');
    assert.equal(mock.terminals.length, 2);
    assert.equal(mock.terminals[1].name, 'Terminal Flow: T-n');
    assert.deepEqual(mock.terminals[1].sent, ['echo n']);
});

test('CommandRunner.runCommand aborts when variables are invalid', async () => {
    const { dm, runner } = await setup();
    await dm.commandService.saveCommand(c('a', { command: 'echo $X' }));
    mock.warningChoice = 'Run and Trust';
    await runner.runCommand('a', { X: 'a\nb' });
    assert.equal(mock.terminals.length, 0);
    assert.match(mock.errors[0], /control characters/);
});

test('CommandRunner.resolveCommand handles special steps, commands and unknown ids', async () => {
    const { dm, runner } = await setup();
    await dm.commandService.saveCommand(c('a'));
    assert.match((await runner.resolveCommand('__echo:hi', true))!, /hi/);
    assert.equal(await runner.resolveCommand('a', false), 'echo a');
    assert.match((await runner.resolveCommand('a', true))!, /Running: T-a.* && echo a$/);
    assert.equal(await runner.resolveCommand('zzz', true), null);
});

test('FlowRunner validates flow existence and emptiness', async () => {
    const { dm, flows } = await setup();
    await flows.runFlow('nope');
    assert.match(mock.errors[0], /Flow not found/);
    await dm.flowService.saveFlow(f('e', []));
    await flows.runFlow('e');
    assert.match(mock.warnings[0], /empty/);
});

test('FlowRunner runs a sequence as one chained line and respects fromIndex', async () => {
    const { dm, flows } = await setup();
    await dm.commandService.saveCommand(c('a'));
    await dm.commandService.saveCommand(c('b'));
    await dm.flowService.saveFlow(f('x', ['a', '__echo:mid', '__cmd:ls', 'b', 'gone']));
    mock.warningChoice = 'Run and Trust';
    mock.config = { newTerminalDelay: 0, printCommandTitle: false };
    await flows.runFlow('x');
    assert.equal(mock.terminals.length, 1);
    assert.equal(mock.terminals[0].sent[0], "echo a && printf '%s\\n' 'mid' && ls && echo b");
    assert.match(mock.warnings.join('\n'), /Command gone in flow not found/);

    await flows.runFlow('x', 3);
    assert.equal(mock.terminals[0].sent[1], 'echo b');

    await flows.runFlow('x', 0, true);
    assert.equal(mock.terminals[0].sent[2], 'echo a');
});

test('FlowRunner does nothing when trust is refused', async () => {
    const { dm, flows } = await setup();
    await dm.commandService.saveCommand(c('a'));
    await dm.flowService.saveFlow(f('x', ['a']));
    mock.config = { newTerminalDelay: 0, requireApprovalForWorkspaceCommands: true };
    mock.warningChoice = undefined;
    await flows.runFlow('x');
    assert.equal(mock.terminals.length, 0);
});

test('FlowRunner splits around steps that need a new terminal and honours flow-level new terminal', async () => {
    const { dm, flows } = await setup();
    await dm.commandService.saveCommand(c('a'));
    await dm.commandService.saveCommand(c('n', { runInNewTerminal: true }));
    await dm.commandService.saveCommand(c('b'));
    await dm.flowService.saveFlow(f('x', ['a', 'n', 'b'], { runInNewTerminal: true }));
    mock.warningChoice = 'Run and Trust';
    mock.config = { newTerminalDelay: 0, printCommandTitle: false };
    await flows.runFlow('x');
    assert.deepEqual(mock.terminals.map(t => t.name), ['Terminal Flow: F-x', 'Terminal Flow: T-n']);
    assert.deepEqual(mock.terminals[0].sent, ['echo a', 'echo b']);
    assert.deepEqual(mock.terminals[1].sent, ['echo n']);
});

test('FlowRunner stops when a buffered step fails before a new-terminal step', async () => {
    const { dm, flows } = await setup();
    await dm.commandService.saveCommand(c('a'));
    await dm.commandService.saveCommand(c('n', { runInNewTerminal: true }));
    await dm.flowService.saveFlow(f('x', ['a', 'n']));
    mock.warningChoice = 'Run and Trust';
    mock.config = { newTerminalDelay: 0, printCommandTitle: false };
    const end = new EventEmitter<{ execution: object; exitCode: number | undefined }>();
    (vscode.window as any).onDidEndTerminalShellExecution = end.event;
    const origCreate = (vscode.window as any).createTerminal;
    (vscode.window as any).createTerminal = (name: string) => {
        const t = origCreate(name) as FakeTerminal;
        t.shellIntegration = { executeCommand: () => { const e = {}; setTimeout(() => end.fire({ execution: e, exitCode: 1 }), 1); return e; } };
        return t;
    };
    await flows.runFlow('x');
    (vscode.window as any).createTerminal = origCreate;
    assert.equal(mock.terminals.length, 1);
    assert.match(mock.warnings[mock.warnings.length - 1], /step failed/);
});

test('searchAndRun reports empty state, and dispatches commands and flows', async () => {
    const { dm, runner, flows } = await setup();
    await searchAndRun(dm, runner, flows);
    assert.match(mock.infos[0], /No Terminal Flow/);

    await dm.commandService.saveCommand(c('a', { category: 'Cat', description: 'd' }));
    await dm.flowService.saveFlow(f('x', ['a']));
    const calls: string[] = [];
    const fakeRunner = { runCommand: (id: string) => calls.push(`cmd:${id}`) } as unknown as CommandRunner;
    const fakeFlows = { runFlow: (id: string) => calls.push(`flow:${id}`) } as unknown as FlowRunner;

    mock.quickPickResult = undefined;
    await searchAndRun(dm, fakeRunner, fakeFlows);
    assert.equal(mock.quickPickItems.length, 2);
    assert.match((mock.quickPickItems[0] as { description: string }).description, /^Cat/);
    assert.equal((mock.quickPickItems[1] as { description: string }).description, 'Flow');
    assert.deepEqual(calls, []);

    mock.quickPickResult = { type: 'command', id: 'a' };
    await searchAndRun(dm, fakeRunner, fakeFlows);
    mock.quickPickResult = { type: 'flow', id: 'x' };
    await searchAndRun(dm, fakeRunner, fakeFlows);
    assert.deepEqual(calls, ['cmd:a', 'flow:x']);
});
