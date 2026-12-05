import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'fs/promises';
import * as os from 'os';
import * as path from 'path';
import { Store } from '../utils/Store';
import { CommandService } from '../services/CommandService';
import { FlowService } from '../services/FlowService';
import { log } from '../utils/logger';
import { mock } from './mocks/vscode';
import { Command, Flow } from '../shared/types';

const tmp = () => fs.mkdtemp(path.join(os.tmpdir(), 'tf-'));
const cmd = (id: string, category = '', source?: 'workspace' | 'user'): Command => ({ id, title: id, description: '', category, command: `echo ${id}`, ...(source ? { source } : {}) });

test('logger writes to the output channel, notifies on request and disposes', () => {
    mock.reset();
    log.info('hello');
    log.error('bad');
    assert.deepEqual(mock.channel.lines, ['[info] hello', '[error] bad']);
    assert.equal(mock.errors.length, 0);
    log.error('loud', true);
    assert.deepEqual(mock.errors, ['Terminal Flow: loud']);
    log.dispose();
    assert.equal(mock.channel.disposed, true);
    log.dispose();
});

test('Store returns default when file is missing or empty, without sharing the default', async () => {
    mock.reset();
    const dir = await tmp();
    const s = new Store<string[]>(dir, 'a.json', []);
    const first = await s.read();
    first.push('x');
    assert.deepEqual(await s.read(), []);
    await fs.writeFile(path.join(dir, 'a.json'), '   ');
    assert.deepEqual(await s.read(), []);
});

test('Store writes atomically and reads back; update applies fn', async () => {
    mock.reset();
    const dir = path.join(await tmp(), 'nested');
    const s = new Store<number[]>(dir, 'n.json', []);
    await s.write([1]);
    await s.update(c => [...c, 2]);
    assert.deepEqual(await s.read(), [1, 2]);
    assert.deepEqual((await fs.readdir(dir)), ['n.json']);
});

test('Store backs up corrupt JSON and falls back to default', async () => {
    mock.reset();
    const dir = await tmp();
    await fs.writeFile(path.join(dir, 'c.json'), '{nope');
    const s = new Store<string[]>(dir, 'c.json', ['d']);
    assert.deepEqual(await s.read(), ['d']);
    assert.ok((await fs.readdir(dir)).some(f => f.endsWith('.bak')));
    assert.ok(mock.errors.length > 0);
    await s.update(c => [...c, 'e']);
    assert.deepEqual(await s.read(), ['d', 'e']);
});

test('Store reports unreadable path (directory instead of file) and write failures', async () => {
    mock.reset();
    const dir = await tmp();
    await fs.mkdir(path.join(dir, 'x.json'));
    const s = new Store<string[]>(dir, 'x.json', []);
    assert.deepEqual(await s.read(), []);
    assert.ok(mock.channel.lines.some(l => l.includes('Failed to read')));
    await s.write(['a']);
    assert.ok(mock.errors.some(e => e.includes('Failed to save')));
});

test('Store serializes concurrent updates', async () => {
    mock.reset();
    const s = new Store<number[]>(await tmp(), 's.json', []);
    await Promise.all([1, 2, 3, 4, 5].map(n => s.update(c => [...c, n])));
    assert.deepEqual((await s.read()).sort(), [1, 2, 3, 4, 5]);
});

test('BaseService saves, upserts, deletes and cleans categories', async () => {
    mock.reset();
    const ws = await tmp(), user = await tmp();
    const svc = new CommandService(ws, user);
    let changes = 0;
    svc.onDidChange(() => changes++);

    await svc.saveCommand(cmd('a', 'A'));
    await svc.saveCommand(cmd('b', 'B', 'user'));
    await svc.saveCommand({ ...cmd('a', 'A'), title: 'renamed' });
    let all = await svc.getCommands();
    assert.equal(all.length, 2);
    assert.equal(all.find(c => c.id === 'a')?.title, 'renamed');
    assert.equal(all.find(c => c.id === 'b')?.source, 'user');
    assert.equal(changes, 3);

    await svc.saveCategoryOrder(['A', 'Zed'], 'workspace');
    assert.deepEqual(await svc.getCategoryOrder('workspace'), ['A']);
    await svc.saveCategoryOrder(['B'], 'user');
    assert.deepEqual(await svc.getCategoryOrder('user'), ['B']);

    await svc.deleteCommand('missing');
    await svc.deleteCommand('a');
    all = await svc.getCommands();
    assert.deepEqual(all.map(c => c.id), ['b']);
    assert.deepEqual(await svc.getCategoryOrder('workspace'), []);
});

test('BaseService without a user dir keeps everything in the workspace', async () => {
    mock.reset();
    const svc = new CommandService(await tmp());
    await svc.saveCommand(cmd('a', 'A', 'user'));
    await svc.setCommands([cmd('a', 'A'), cmd('b', 'B')]);
    assert.deepEqual((await svc.getCommands()).map(c => c.source), ['workspace', 'workspace']);
    await svc.saveCategoryOrder(['A', 'B'], 'user');
    assert.deepEqual(await svc.getCategoryOrder('user'), ['A', 'B']);
    await svc.renameCategory('A', 'AA', 'user');
    assert.equal((await svc.getCommands()).find(c => c.id === 'a')?.category, 'AA');
    await svc.importCommands([cmd('c', 'C')]);
    assert.equal((await svc.getCommands()).length, 3);
});

test('BaseService moves items between scopes and ignores no-ops', async () => {
    mock.reset();
    const svc = new CommandService(await tmp(), await tmp());
    await svc.saveCommand(cmd('a', 'A'));
    await svc.moveCommand('a', 'workspace');
    await svc.moveCommand('nope', 'user');
    assert.equal((await svc.getCommands())[0].source, 'workspace');
    await svc.moveCommand('a', 'user');
    assert.equal((await svc.getCommands())[0].source, 'user');
    await svc.moveCommand('a', 'workspace');
    assert.equal((await svc.getCommands())[0].source, 'workspace');
});

test('BaseService.setItems splits by source and getItemsByIds filters', async () => {
    mock.reset();
    const svc = new CommandService(await tmp(), await tmp());
    await svc.setCommands([cmd('a', '', 'workspace'), cmd('b', '', 'user'), cmd('c')]);
    const all = await svc.getCommands();
    assert.deepEqual(all.map(c => `${c.id}:${c.source}`), ['a:workspace', 'c:workspace', 'b:user']);
    assert.deepEqual((await svc.getCommandsByIds(['b', 'zzz'])).map(c => c.id), ['b']);
});

test('BaseService.renameCategory renames, merges duplicates and ignores invalid input', async () => {
    mock.reset();
    const svc = new CommandService(await tmp(), await tmp());
    await svc.setCommands([cmd('a', 'A'), cmd('b', 'B'), cmd('c', '')]);
    await svc.saveCategoryOrder(['A', 'B', 'Uncategorized']);
    await svc.renameCategory('A', '  ');
    await svc.renameCategory('A', 'A');
    await svc.renameCategory('Nope', 'X');
    assert.equal((await svc.getCommands()).find(c => c.id === 'a')?.category, 'A');
    await svc.renameCategory('A', ' B ');
    const all = await svc.getCommands();
    assert.equal(all.find(c => c.id === 'a')?.category, 'B');
    assert.deepEqual(await svc.getCategoryOrder(), ['B', 'Uncategorized']);
    await svc.renameCategory('Uncategorized', 'Misc');
    assert.equal((await svc.getCommands()).find(c => c.id === 'c')?.category, 'Misc');
});

test('BaseService.importItems upserts per scope', async () => {
    mock.reset();
    const svc = new CommandService(await tmp(), await tmp());
    await svc.saveCommand(cmd('a', 'A'));
    await svc.importCommands([]);
    await svc.importCommands([{ ...cmd('a', 'A2') }, cmd('u', 'U', 'user')]);
    const all = await svc.getCommands();
    assert.equal(all.find(c => c.id === 'a')?.category, 'A2');
    assert.equal(all.find(c => c.id === 'u')?.source, 'user');
    assert.deepEqual(await svc.getCategoryOrder('user'), []);
});

test('BaseService keeps working after a failing task', async () => {
    mock.reset();
    const svc = new CommandService(await tmp(), await tmp());
    const original = svc.getItems.bind(svc);
    svc.getItems = () => Promise.reject(new Error('boom'));
    await assert.rejects(svc.deleteCommand('x'));
    svc.getItems = original;
    await svc.saveCommand(cmd('a'));
    assert.equal((await svc.getCommands()).length, 1);
});

test('FlowService wraps BaseService operations', async () => {
    mock.reset();
    const svc = new FlowService(await tmp(), await tmp());
    const f = (id: string, source?: 'user'): Flow => ({ id, title: id, description: '', category: 'F', sequence: ['a'], ...(source ? { source } : {}) });
    await svc.saveFlow(f('x'));
    await svc.setFlows([f('x'), f('y', 'user')]);
    assert.equal((await svc.getFlows()).length, 2);
    assert.deepEqual((await svc.getFlowsByIds(['y'])).map(x => x.id), ['y']);
    await svc.moveFlow('y', 'workspace');
    await svc.importFlows([f('z')]);
    assert.equal((await svc.getFlows()).length, 3);
    await svc.deleteFlow('z');
    assert.equal((await svc.getFlows()).length, 2);
});
