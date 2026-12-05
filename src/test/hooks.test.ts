import './mocks/webviewSetup';
import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { create, act } from 'react-test-renderer';
import { posted, resetWebview, dispatchMessage, listenerCount, webviewState } from './mocks/webviewSetup';
import { readPersisted, writePersisted } from '../webview/vscodeApi';
import { usePersistedState } from '../webview/hooks/usePersistedState';
import { useCategoryState } from '../webview/hooks/useCategoryState';
import { useExtensionData } from '../webview/hooks/useExtensionData';
import { useListLogic } from '../webview/hooks/useListLogic';
import { useCommandActions } from '../webview/hooks/useCommandActions';
import { useFlowActions } from '../webview/hooks/useFlowActions';
import { Command, Flow } from '../shared/types';

/** Renders a hook and exposes its latest result. */
function renderHook<R>(hook: () => R) {
    const ref: { current: R } = { current: undefined as unknown as R };
    const Probe = () => { ref.current = hook(); return null; };
    let renderer!: ReturnType<typeof create>;
    act(() => { renderer = create(React.createElement(Probe)); });
    return { result: ref, unmount: () => { act(() => { renderer.unmount(); }); } };
}

test('readPersisted/writePersisted use the webview state', () => {
    resetWebview();
    assert.equal(readPersisted('k', 'fallback'), 'fallback');
    writePersisted('k', 1);
    writePersisted('j', 2);
    assert.equal(readPersisted('k', 0), 1);
    assert.deepEqual(webviewState, { k: 1, j: 2 });
});

test('usePersistedState restores, updates and persists values', () => {
    resetWebview({ a: 'saved' });
    const h = renderHook(() => usePersistedState('a', 'init'));
    assert.equal(h.result.current[0], 'saved');
    act(() => h.result.current[1]('next'));
    assert.equal(h.result.current[0], 'next');
    act(() => h.result.current[1](p => p + '!'));
    assert.equal(webviewState?.a, 'next!');
    const fresh = renderHook(() => usePersistedState('missing', 5));
    assert.equal(fresh.result.current[0], 5);
});

test('useCategoryState expands new categories and toggles/expands/collapses', () => {
    resetWebview();
    let cats = ['A', 'B'];
    const h = renderHook(() => useCategoryState(cats, 'cat'));
    assert.deepEqual(h.result.current.expandedCategories, { A: true, B: true });
    act(() => h.result.current.toggleCategory('A'));
    assert.equal(h.result.current.expandedCategories.A, false);
    act(() => h.result.current.collapseAll());
    assert.deepEqual(h.result.current.expandedCategories, { A: false, B: false });
    act(() => h.result.current.expandAll());
    assert.deepEqual(h.result.current.expandedCategories, { A: true, B: true });
    cats = ['A', 'B', 'C'];
    h.unmount();
    const again = renderHook(() => useCategoryState(cats, 'cat'));
    assert.equal(again.result.current.expandedCategories.C, true);
});

const cmd = (id: string, category = ''): Command => ({ id, title: id, description: '', category, command: id });
const flow = (id: string): Flow => ({ id, title: id, description: '', category: '', sequence: [] });

test('useExtensionData requests a refresh, applies updates, ignores other messages and cleans up', () => {
    resetWebview();
    const h = renderHook(() => useExtensionData());
    assert.deepEqual(posted, [{ type: 'refresh' }]);
    assert.equal(h.result.current.loaded, false);

    act(() => dispatchMessage({ type: 'other' }));
    act(() => dispatchMessage(undefined));
    assert.equal(h.result.current.loaded, false);

    act(() => dispatchMessage({ type: 'updateData', commands: [cmd('a')], flows: [flow('f')], commandCategoryOrder: undefined, flowCategoryOrder: ['X'], scope: 'user', tab: 'flows' }));
    const r = h.result.current;
    assert.equal(r.loaded, true);
    assert.equal(r.commands.length, 1);
    assert.deepEqual(r.commandCategoryOrder, []);
    assert.deepEqual(r.flowCategoryOrder, ['X']);
    assert.equal(r.scope, 'user');
    assert.equal(r.tab, 'flows');

    act(() => dispatchMessage({ type: 'updateData', commands: [], flows: [] }));
    assert.equal(h.result.current.scope, 'user');

    act(() => h.result.current.setScope('workspace'));
    act(() => h.result.current.setTab('commands'));
    assert.deepEqual(posted.slice(1), [{ type: 'saveScope', scope: 'workspace' }, { type: 'saveTab', tab: 'commands' }]);
    act(() => h.result.current.sendMessage('importCommands'));
    assert.deepEqual(posted[posted.length - 1], { type: 'importCommands' });

    assert.equal(listenerCount('message'), 1);
    h.unmount();
    assert.equal(listenerCount('message'), 0);
});

function listLogic(items: Command[], order: string[], over: Partial<Parameters<typeof useListLogic<Command>>[0]> = {}) {
    const reorderItems: Command[][] = [], reorderCats: string[][] = [];
    const h = renderHook(() => useListLogic<Command>({
        items, categoryOrder: order, storageKey: 'list',
        filterCallback: (i, q) => i.title.toLowerCase().includes(q),
        onReorderItems: x => reorderItems.push(x), onReorderCategories: x => reorderCats.push(x), ...over
    }));
    return { h, reorderItems, reorderCats };
}

test('useListLogic groups, sorts by custom order then alphabetically', () => {
    resetWebview();
    const items = [cmd('a', 'Z'), cmd('b', 'B'), cmd('c'), cmd('d', 'A')];
    const { h } = listLogic(items, ['Z']);
    assert.deepEqual(h.result.current.sortedCategories, ['Z', 'A', 'B', 'Uncategorized']);
    assert.deepEqual(h.result.current.groupedItems.Uncategorized.map(i => i.id), ['c']);
    assert.equal(h.result.current.filteredItems.length, 4);
    const both = listLogic([cmd('x', 'A'), cmd('y', 'B')], ['B', 'A']).h;
    assert.deepEqual(both.result.current.sortedCategories, ['B', 'A']);
});

test('useListLogic filters by search query', () => {
    resetWebview({ 'list.search': '  ' });
    assert.equal(listLogic([cmd('a'), cmd('b')], []).h.result.current.filteredItems.length, 2);
    resetWebview({ 'list.search': 'A' });
    const { h } = listLogic([cmd('a'), cmd('b')], []);
    assert.deepEqual(h.result.current.filteredItems.map(i => i.id), ['a']);
    act(() => h.result.current.setSearchQuery('zzz'));
    assert.equal(h.result.current.filteredItems.length, 0);
});

test('useListLogic moves categories, appending unknown ones to the order', () => {
    resetWebview();
    const items = [cmd('a', 'A'), cmd('b', 'B'), cmd('c', 'C')];
    const { h, reorderCats } = listLogic(items, ['A']);
    act(() => h.result.current.moveCategoryUp('A'));
    act(() => h.result.current.moveCategoryUp('Nope'));
    act(() => h.result.current.moveCategoryDown('C'));
    assert.equal(reorderCats.length, 0);
    act(() => h.result.current.moveCategoryDown('A'));
    assert.deepEqual(reorderCats[0], ['B', 'A', 'C']);
    act(() => h.result.current.moveCategoryUp('C'));
    assert.deepEqual(reorderCats[1], ['A', 'C', 'B']);
});

test('useListLogic moves items within a category only', () => {
    resetWebview();
    const items = [cmd('a', 'A'), cmd('x', 'B'), cmd('b', 'A'), cmd('c', 'A')];
    const { h, reorderItems } = listLogic(items, []);
    act(() => h.result.current.moveItemUp('a'));
    act(() => h.result.current.moveItemDown('c'));
    act(() => h.result.current.moveItemUp('nope'));
    assert.equal(reorderItems.length, 0);
    act(() => h.result.current.moveItemDown('a'));
    assert.deepEqual(reorderItems[0].map(i => i.id), ['b', 'x', 'a', 'c']);
    act(() => h.result.current.moveItemUp('c'));
    assert.deepEqual(reorderItems[1].map(i => i.id), ['a', 'x', 'c', 'b']);
});

function actionsHarness<T>(hook: (p: any) => T, scope: 'workspace' | 'user' = 'workspace') {
    const sent: unknown[] = [], views: string[] = [], edits: unknown[] = [];
    const sendMessage = (type: string, payload?: object) => sent.push({ type, ...(payload || {}) });
    const h = renderHook(() => hook({ scope, setView: (v: string) => views.push(v), setEditingItem: (i: unknown) => edits.push(i), sendMessage }));
    return { h, sent, views, edits };
}

test('useCommandActions sends the right messages', () => {
    resetWebview();
    const { h, sent, views, edits } = actionsHarness(useCommandActions, 'user');
    const a = h.result.current;
    const withSource = { ...cmd('a'), source: 'workspace' as const };
    a.handleSave(withSource);
    a.handleSave(cmd('b'));
    assert.equal((sent[0] as any).data.source, 'workspace');
    assert.equal((sent[1] as any).data.source, 'user');
    assert.deepEqual(views, ['list', 'list']);
    assert.deepEqual(edits, [undefined, undefined]);
    a.handleDelete('a');
    a.handleMove('a');
    a.handleDuplicate(cmd('a'));
    a.handleExport();
    a.handleExport('a');
    a.handleImport();
    const rest = sent.slice(2) as any[];
    assert.deepEqual(rest[0], { type: 'deleteCommand', id: 'a' });
    assert.deepEqual(rest[1], { type: 'moveCommand', id: 'a', targetSource: 'workspace' });
    assert.equal(rest[2].data.title, 'a (copy)');
    assert.notEqual(rest[2].data.id, 'a');
    assert.deepEqual(rest[3], { type: 'exportCommands', ids: undefined });
    assert.deepEqual(rest[4], { type: 'exportCommands', ids: ['a'] });
    assert.deepEqual(rest[5], { type: 'importCommands' });
    const ws = actionsHarness(useCommandActions, 'workspace');
    ws.h.result.current.handleMove('x');
    assert.equal((ws.sent[0] as any).targetSource, 'user');
});

test('useFlowActions sends the right messages', () => {
    resetWebview();
    const { h, sent, views, edits } = actionsHarness(useFlowActions, 'workspace');
    const a = h.result.current;
    a.handleSave(flow('f'));
    assert.equal((sent[0] as any).data.source, 'workspace');
    assert.deepEqual(views, ['list']);
    assert.deepEqual(edits, [undefined]);
    a.handleDelete('f');
    a.handleMove('f');
    a.handleDuplicate(flow('f'));
    a.handleExport('f');
    a.handleExport();
    a.handleImport();
    const rest = sent.slice(1) as any[];
    assert.deepEqual(rest[0], { type: 'deleteFlow', id: 'f' });
    assert.deepEqual(rest[1], { type: 'moveFlow', id: 'f', targetSource: 'user' });
    assert.equal(rest[2].data.title, 'f (copy)');
    assert.deepEqual(rest[3], { type: 'exportFlows', ids: ['f'] });
    assert.deepEqual(rest[4], { type: 'exportFlows', ids: undefined });
    assert.deepEqual(rest[5], { type: 'importFlows' });
});

test('useListLogic.moveItemTo moves before a target, adopting its category, or to the end of a category', () => {
    resetWebview();
    const items = [cmd('a', 'X'), cmd('b', 'X'), cmd('c', 'Y')];
    const { h, reorderItems } = listLogic(items, []);
    act(() => h.result.current.moveItemTo('c', 'a'));
    assert.deepEqual(reorderItems[0].map(i => `${i.id}${i.category}`), ['cX', 'aX', 'bX']);
    act(() => h.result.current.moveItemTo('a', undefined, 'Y'));
    assert.deepEqual(reorderItems[1].map(i => `${i.id}${i.category}`), ['bX', 'cY', 'aY']);
    act(() => h.result.current.moveItemTo('a', 'a'));
    assert.equal(reorderItems.length, 2);
});
