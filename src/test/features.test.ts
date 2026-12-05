import test from 'node:test';
import assert from 'node:assert/strict';
import * as vscode from 'vscode';
import { mock, FakeTerminal, EventEmitter } from './mocks/vscode';
import { matchesQuery, parseTags } from '../shared/search';
import { parseVariables, replaceVariables } from '../shared/variables';
import { parseMakefile, parseJustfile, parsePackageScripts, parseTasksJson, detectPackageManager, composeCommands } from '../utils/detect';
import { toShellScript, toGithubActions, toMarkdown } from '../utils/flowExport';
import { wrapWithCwdEnv } from '../utils/shell';
import { RunTracker } from '../services/RunTracker';
import { TerminalService } from '../services/TerminalService';
import { parseWebviewMessage } from '../shared/validate';
import { Command, Flow, RunRecord } from '../shared/types';

const memento = () => {
    const data = new Map<string, unknown>();
    return { get: <T>(k: string, d?: T) => (data.has(k) ? data.get(k) as T : d), update: async (k: string, v: unknown) => { data.set(k, v); } } as unknown as vscode.Memento;
};

test('matchesQuery supports #tag prefixes, substrings and fuzzy titles; parseTags normalizes', () => {
    const item = { title: 'Build Release', text: 'npm run build', tags: ['ci', 'release'] };
    assert.ok(matchesQuery(item, '#rel'));
    assert.ok(matchesQuery(item, 'bld #ci'));
    assert.ok(matchesQuery(item, 'npm'));
    assert.ok(!matchesQuery(item, '#deploy'));
    assert.ok(!matchesQuery(item, 'xyz'));
    assert.deepEqual(parseTags('#ci, build ci  '), ['ci', 'build']);
});

test('parseVariables reads typed tokens and replaceVariables falls back sensibly', () => {
    const cmd = 'deploy ${env:choice:dev|prod} ${b:branch} ${msg:text:hi} $USER ${env}';
    assert.deepEqual(parseVariables(cmd), [
        { name: 'env', kind: 'choice', options: ['dev', 'prod'] },
        { name: 'b', kind: 'branch' },
        { name: 'msg', kind: 'text', defaultValue: 'hi' },
        { name: 'USER', kind: 'text' }
    ]);
    assert.equal(replaceVariables(cmd, s => (s.name === 'env' ? 'prod' : undefined)), 'deploy prod $b $msg $USER prod');
});

test('detect parsers find scripts, targets, recipes and tasks', () => {
    assert.equal(detectPackageManager(['package.json', 'pnpm-lock.yaml']), 'pnpm');
    const npm = parsePackageScripts('{"scripts":{"build":"tsc","x":1}}', 'yarn');
    assert.deepEqual(npm.map(c => [c.id, c.command, c.description]), [['detected:npm:build', 'yarn run build', 'tsc']]);
    assert.deepEqual(parsePackageScripts('not json', 'npm'), []);
    assert.deepEqual(parseMakefile('.PHONY: a\nbuild test: deps\n\tcc\n%.o: %.c\nVAR := 1\n').map(c => c.title), ['build', 'test']);
    const just = parseJustfile('# Run tests\ntest:\n  go test\n_hidden:\ndeploy env:\nset shell := ["bash"]\n');
    assert.deepEqual(just.map(c => [c.title, c.command, c.description]), [['test', 'just test', 'Run tests'], ['deploy', 'just deploy ${args}', '']]);
    const tasks = parseTasksJson('{ // c\n "tasks": [{ "label": "lint", "command": "eslint", "args": ["."] }, { "x": 1 }, ], }');
    assert.deepEqual(tasks.map(t => [t.title, t.command, t.taskLabel]), [['lint', 'eslint .', 'lint']]);
    assert.equal(composeCommands('dev.compose.yml')[0].command, 'docker compose -f dev.compose.yml up -d');
});

test('flow export renders shell, Markdown and GitHub Actions', () => {
    const commands: Record<string, Command> = { b: { id: 'b', title: 'Build', description: '', category: '', command: 'make', cwd: 'app', env: { A: "it's" } } };
    const flow: Flow = { id: 'f', title: 'Ship It', description: '', category: '', sequence: ['b', '__sleep:1500', '__echo:done', '__confirm:Go?', 'gone'] };
    const sh = toShellScript(flow, id => commands[id]);
    assert.match(sh, /set -euo pipefail/);
    assert.match(sh, /\(cd 'app' && export A='it'\\''s' && make\)/);
    assert.match(sh, /sleep 1\.5/);
    assert.match(sh, /# Missing command: gone/);
    const gh = toGithubActions({ ...flow, continueOnError: true }, id => commands[id]);
    assert.match(gh, /ship-it:/);
    assert.match(gh, /working-directory: "app"/);
    assert.match(gh, /continue-on-error: true/);
    assert.match(gh, /# Skipped confirm step: Go\?/);
    assert.match(toMarkdown(flow, id => commands[id]), /3\. Print: done/);
});

test('wrapWithCwdEnv uses a subshell on posix and skips invalid env names', () => {
    assert.equal(wrapWithCwdEnv('ls', undefined, undefined), 'ls');
    assert.equal(wrapWithCwdEnv('ls', '/a b', { X: '1', 'bad-name': '2' }), "(cd '/a b' && export X='1' && ls)");
    assert.match(wrapWithCwdEnv('ls', 'd', { X: '1' }, 'powershell'), /^& \{ Push-Location .*\$env:X = .*try \{ ls \} finally \{ Pop-Location \} \}$/);
    assert.match(wrapWithCwdEnv('dir', 'd', undefined, 'cmd'), /^pushd .* && dir & popd$/);
});

test('RunTracker tracks steps, persists capped history and cancels with Ctrl+C', () => {
    let now = 1000;
    const tracker = new RunTracker(memento(), () => now);
    const finished: (RunRecord | undefined)[] = [];
    tracker.onDidChange(r => finished.push(r));
    const run = tracker.start('flow', 'f', 'Flow', 2);
    run.step(0, 'success'); run.step(5, 'failed');
    assert.deepEqual(tracker.runs['flow:f'].steps, ['success', undefined]);
    const term = new FakeTerminal('t');
    run.terminal = term as unknown as vscode.Terminal;
    assert.ok(tracker.cancel('flow:f'));
    assert.deepEqual(term.sent, ['\x03']);
    now = 3500;
    run.finish('failed', 1);
    run.finish('success');
    assert.equal(tracker.history.length, 1);
    assert.deepEqual([tracker.history[0].status, tracker.history[0].durationMs], ['cancelled', 2500]);
    assert.equal(tracker.runs['flow:f'], undefined);
    assert.equal(finished.filter(Boolean).length, 1);
    for (let i = 0; i < 60; i++) tracker.start('command', `c${i}`, 'c').finish('success', 0);
    assert.equal(tracker.history.length, 50);
    tracker.clearHistory();
    assert.equal(tracker.history.length, 0);
});

function integratedTerminal(codes: number[]) {
    const end = new EventEmitter<{ execution: object; exitCode: number | undefined }>();
    (vscode.window as any).onDidEndTerminalShellExecution = end.event;
    const t = new FakeTerminal('t');
    const ran: string[] = [];
    t.shellIntegration = { executeCommand: (c: string) => { ran.push(c); const e = {}; const code = codes.shift(); setTimeout(() => end.fire({ execution: e, exitCode: code }), 1); return e; } };
    return { t: t as unknown as vscode.Terminal, ran };
}

test('runSteps retries failed steps and stops unless continueOnError is set', async () => {
    mock.reset();
    const service = new TerminalService();
    let { t, ran } = integratedTerminal([1, 0, 0]);
    const steps: string[] = [];
    let result = await service.runSteps(t, ['a', 'b'], { separator: ' && ', retries: 1, onStep: (i, s) => steps.push(`${i}:${s}`) });
    assert.deepEqual(ran, ['a', 'a', 'b']);
    assert.equal(result.status, 'success');
    assert.deepEqual(steps, ['0:running', '0:success', '1:running', '1:success']);

    ({ t, ran } = integratedTerminal([2, 0]));
    result = await service.runSteps(t, ['a', 'b'], { separator: ' && ' });
    assert.deepEqual([ran, result.status, result.exitCode], [['a'], 'failed', 2]);

    ({ t, ran } = integratedTerminal([2, 0]));
    result = await service.runSteps(t, ['a', 'b'], { separator: '; ', continueOnError: true });
    assert.deepEqual([ran, result.status], [['a', 'b'], 'failed']);

    mock.reset();
    const plain = new FakeTerminal('p');
    result = await service.runSteps(plain as unknown as vscode.Terminal, ['a', 'b'], { separator: ' && ' });
    assert.deepEqual([plain.sent, result.status], [['a && b'], 'unknown']);
    service.dispose();
});

test('parseWebviewMessage validates new message types and fields', () => {
    assert.deepEqual(parseWebviewMessage({ type: 'togglePin', key: 'cmd:a' }), { type: 'togglePin', key: 'cmd:a' });
    assert.deepEqual(parseWebviewMessage({ type: 'runFlow', id: 'f', fromIndex: 2 }), { type: 'runFlow', id: 'f', fromIndex: 2 });
    assert.equal(parseWebviewMessage({ type: 'pickVariable', requestId: 'r1', name: 'x', kind: 'nope' }), undefined);
    assert.equal(parseWebviewMessage({ type: 'setLocked', locked: 'yes' }), undefined);
    const data = { id: 'a', title: 'A', description: '', category: '', command: 'ls', env: { OK: '1' }, tags: ['x'], dangerous: true, cwd: 'd' };
    assert.equal(parseWebviewMessage({ type: 'saveCommand', data: { ...data, env: { 'bad name': '2' } } }), undefined);
    const saved = parseWebviewMessage({ type: 'saveCommand', data });
    assert.ok(saved && saved.type === 'saveCommand');
    assert.deepEqual([saved.data.env, saved.data.tags, saved.data.dangerous, saved.data.cwd], [{ OK: '1' }, ['x'], true, 'd']);
    const flow = parseWebviewMessage({ type: 'saveFlow', data: { id: 'f', title: 'F', description: '', category: '', sequence: [], retries: 9 } });
    assert.ok(!flow || (flow.type === 'saveFlow' && (flow.data.retries ?? 0) <= 5));
});
