import test from 'node:test';
import assert from 'node:assert/strict';
import { parseWebviewMessage, parseCommandsImport, parseFlowsImport, toCommand, toFlow, toCommands, toFlows } from '../shared/validate';

const cmd = { id: 'a', title: 't', command: 'ls' };

test('toCommand applies defaults and keeps optional fields', () => {
    assert.deepEqual(toCommand(cmd), { id: 'a', title: 't', description: '', category: '', command: 'ls' });
    assert.deepEqual(
        toCommand({ ...cmd, description: 'd', category: 'c', runInNewTerminal: true, source: 'user' }),
        { id: 'a', title: 't', description: 'd', category: 'c', runInNewTerminal: true, source: 'user', command: 'ls' }
    );
});

test('toCommand rejects invalid shapes', () => {
    assert.equal(toCommand(null), null);
    assert.equal(toCommand([]), null);
    assert.equal(toCommand({ ...cmd, id: '' }), null);
    assert.equal(toCommand({ ...cmd, id: 'x'.repeat(201) }), null);
    assert.equal(toCommand({ ...cmd, title: 5 }), null);
    assert.equal(toCommand({ ...cmd, description: 5 }), null);
    assert.equal(toCommand({ ...cmd, category: 5 }), null);
    assert.equal(toCommand({ ...cmd, runInNewTerminal: 'yes' }), null);
    assert.equal(toCommand({ ...cmd, source: 'other' }), null);
    assert.equal(toCommand({ id: 'a', title: 't' }), null);
    assert.equal(toCommand({ ...cmd, command: 'x'.repeat(20001) }), null);
});

test('toFlow validates sequence', () => {
    assert.deepEqual(toFlow({ id: 'f', title: 't', sequence: ['a'] }), { id: 'f', title: 't', description: '', category: '', sequence: ['a'] });
    assert.equal(toFlow({ id: 'f', title: 't' }), null);
    assert.equal(toFlow({ id: 'f', title: 't', sequence: [1] }), null);
    assert.equal(toFlow({ id: 'f', title: 't', sequence: new Array(501).fill('a') }), null);
    assert.equal(toFlow('x'), null);
});

test('toCommands and toFlows reject non-arrays and invalid entries', () => {
    assert.equal(toCommands('x'), null);
    assert.equal(toCommands([cmd, { id: 1 }]), null);
    assert.deepEqual(toCommands([]), []);
    assert.equal(toFlows({}), null);
    assert.equal(toFlows(new Array(5001).fill({ id: 'f', title: 't', sequence: [] })), null);
});

test('parseWebviewMessage runCommand and copyCommand variables', () => {
    assert.deepEqual(parseWebviewMessage({ type: 'runCommand', id: 'a', variables: { X: '1' } }), { type: 'runCommand', id: 'a', variables: { X: '1' } });
    assert.deepEqual(parseWebviewMessage({ type: 'copyCommand', id: 'a' }), { type: 'copyCommand', id: 'a', variables: undefined });
    assert.equal(parseWebviewMessage({ type: 'runCommand', id: 'a', variables: 'x' }), undefined);
    assert.equal(parseWebviewMessage({ type: 'runCommand', id: 'a', variables: { 'bad name': '1' } }), undefined);
    assert.equal(parseWebviewMessage({ type: 'runCommand', id: 'a', variables: { X: 1 } }), undefined);
    assert.equal(parseWebviewMessage({ type: 'runCommand', id: 'a', variables: { X: 'x'.repeat(4001) } }), undefined);
    assert.equal(parseWebviewMessage('x'), undefined);
    assert.equal(parseWebviewMessage({ type: 5 }), undefined);
});

test('parseWebviewMessage runFlow fromIndex', () => {
    assert.deepEqual(parseWebviewMessage({ type: 'runFlow', id: 'f', fromIndex: 2 }), { type: 'runFlow', id: 'f', fromIndex: 2 });
    assert.deepEqual(parseWebviewMessage({ type: 'runFlow', id: 'f' }), { type: 'runFlow', id: 'f', fromIndex: undefined });
    assert.equal(parseWebviewMessage({ type: 'runFlow', id: 'f', fromIndex: -1 }), undefined);
    assert.equal(parseWebviewMessage({ type: 'runFlow', id: 'f', fromIndex: 1.5 }), undefined);
    assert.equal(parseWebviewMessage({ type: 'runFlow', id: 5 }), undefined);
});

test('parseWebviewMessage save, delete and reorder messages', () => {
    assert.equal(parseWebviewMessage({ type: 'saveCommand', data: cmd })?.type, 'saveCommand');
    assert.equal(parseWebviewMessage({ type: 'saveCommand', data: {} }), undefined);
    assert.equal(parseWebviewMessage({ type: 'saveFlow', data: { id: 'f', title: 't', sequence: [] } })?.type, 'saveFlow');
    assert.equal(parseWebviewMessage({ type: 'saveFlow', data: {} }), undefined);
    assert.deepEqual(parseWebviewMessage({ type: 'deleteCommand', id: 'a' }), { type: 'deleteCommand', id: 'a' });
    assert.deepEqual(parseWebviewMessage({ type: 'deleteFlow', id: 'a' }), { type: 'deleteFlow', id: 'a' });
    assert.equal(parseWebviewMessage({ type: 'deleteFlow' }), undefined);
    assert.equal(parseWebviewMessage({ type: 'reorderCommands', data: [cmd] })?.type, 'reorderCommands');
    assert.equal(parseWebviewMessage({ type: 'reorderCommands', data: 'x' }), undefined);
    assert.equal(parseWebviewMessage({ type: 'reorderFlows', data: [{ id: 'f', title: 't', sequence: [] }] })?.type, 'reorderFlows');
    assert.equal(parseWebviewMessage({ type: 'reorderFlows', data: [1] }), undefined);
});

test('parseWebviewMessage category, move and misc messages', () => {
    assert.deepEqual(parseWebviewMessage({ type: 'saveCommandCategoryOrder', data: ['a'] }), { type: 'saveCommandCategoryOrder', data: ['a'] });
    assert.equal(parseWebviewMessage({ type: 'saveFlowCategoryOrder', data: [1] }), undefined);
    assert.deepEqual(parseWebviewMessage({ type: 'renameCommandCategory', oldName: 'a', newName: 'b' }), { type: 'renameCommandCategory', oldName: 'a', newName: 'b' });
    assert.equal(parseWebviewMessage({ type: 'renameFlowCategory', oldName: 'a' }), undefined);
    assert.deepEqual(parseWebviewMessage({ type: 'moveCommand', id: 'a', targetSource: 'user' }), { type: 'moveCommand', id: 'a', targetSource: 'user' });
    assert.equal(parseWebviewMessage({ type: 'moveFlow', id: 'a', targetSource: 'bad' }), undefined);
    assert.deepEqual(parseWebviewMessage({ type: 'copyToClipboard', text: 'x' }), { type: 'copyToClipboard', text: 'x' });
    assert.equal(parseWebviewMessage({ type: 'copyToClipboard', text: 1 }), undefined);
    assert.deepEqual(parseWebviewMessage({ type: 'saveScope', scope: 'workspace' }), { type: 'saveScope', scope: 'workspace' });
    assert.equal(parseWebviewMessage({ type: 'saveScope', scope: 'x' }), undefined);
    assert.deepEqual(parseWebviewMessage({ type: 'saveTab', tab: 'flows' }), { type: 'saveTab', tab: 'flows' });
    assert.equal(parseWebviewMessage({ type: 'saveTab', tab: 'x' }), undefined);
});

test('parseWebviewMessage export, import and refresh', () => {
    assert.deepEqual(parseWebviewMessage({ type: 'exportCommands', ids: ['a'] }), { type: 'exportCommands', ids: ['a'] });
    assert.deepEqual(parseWebviewMessage({ type: 'exportFlows' }), { type: 'exportFlows', ids: undefined });
    assert.equal(parseWebviewMessage({ type: 'exportFlows', ids: 'a' }), undefined);
    for (const type of ['importCommands', 'importFlows', 'refresh']) {
        assert.deepEqual(parseWebviewMessage({ type, extra: 1 }), { type });
    }
});

test('import parsing accepts wrapped formats and rejects bad ones', () => {
    assert.equal(parseCommandsImport({ commands: [cmd] })?.length, 1);
    assert.equal(parseCommandsImport([cmd])?.length, 1);
    assert.equal(parseCommandsImport({}), null);
    assert.equal(parseCommandsImport(5), null);
    assert.deepEqual(parseFlowsImport({}), { flows: [], commands: [] });
    const r = parseFlowsImport({ flows: [{ id: 'f', title: 't', sequence: [] }], commands: [cmd] });
    assert.equal(r?.flows.length, 1);
    assert.equal(r?.commands.length, 1);
    assert.equal(parseFlowsImport({ flows: 'x' }), null);
    assert.equal(parseFlowsImport({ commands: [{ id: 1 }] }), null);
    assert.equal(parseFlowsImport([]), null);
});
