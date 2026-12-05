import test from 'node:test';
import assert from 'node:assert/strict';
import { detectShell, shellQuote, interpolateVariables, getChainSeparator, looksLikeSecret } from '../utils/shell';
import { parseWebviewMessage, parseCommandsImport, parseFlowsImport } from '../shared/validate';

test('shellQuote escapes single quotes for posix', () => {
    assert.equal(shellQuote("it's"), `'it'\\''s'`);
});

test('interpolateVariables leaves safe values bare and quotes metacharacters', () => {
    assert.equal(interpolateVariables('echo $A', { A: 'hello' }), 'echo hello');
    assert.equal(interpolateVariables('echo $A', { A: 'a; rm -rf /' }), `echo 'a; rm -rf /'`);
});

test('interpolateVariables skips blanks, respects word boundary, rejects control chars', () => {
    assert.equal(interpolateVariables('echo $A $AB', { A: '' }), 'echo $A $AB');
    assert.equal(interpolateVariables('echo $A $AB', { A: 'x' }), 'echo x $AB');
    assert.throws(() => interpolateVariables('echo $A', { A: 'x\ny' }));
});

test('detectShell and chain separator', () => {
    assert.equal(detectShell('/bin/zsh', 'darwin'), 'posix');
    assert.equal(detectShell('C:\\pwsh.exe', 'win32'), 'powershell');
    assert.equal(getChainSeparator('powershell'), '; ');
    assert.equal(getChainSeparator('posix'), ' && ');
});

test('looksLikeSecret flags inline credentials', () => {
    assert.equal(looksLikeSecret('curl -H "token=abcdef123"'), true);
    assert.equal(looksLikeSecret('ls -la'), false);
});

test('parseWebviewMessage rejects unknown and malformed messages', () => {
    assert.equal(parseWebviewMessage({ type: 'nope' }), undefined);
    assert.equal(parseWebviewMessage({ type: 'runCommand' }), undefined);
    assert.equal(parseWebviewMessage(null), undefined);
    assert.deepEqual(parseWebviewMessage({ type: 'runCommand', id: 'a', interpolatedCommand: 'rm -rf /' })?.type, 'runCommand');
});

test('parseWebviewMessage drops unexpected fields from runCommand', () => {
    const m = parseWebviewMessage({ type: 'runCommand', id: 'a', interpolatedCommand: 'rm -rf /' }) as any;
    assert.equal(m.interpolatedCommand, undefined);
});

test('import parsing rejects invalid items and strips extra fields', () => {
    assert.equal(parseCommandsImport([{ id: 1 }]), null);
    const ok = parseCommandsImport([{ id: 'a', title: 't', command: 'ls', evil: true }]);
    assert.ok(ok);
    assert.equal((ok![0] as any).evil, undefined);
    assert.ok(parseFlowsImport({ flows: [{ id: 'f', title: 't', sequence: ['a'] }] }));
    assert.equal(parseFlowsImport('x'), null);
});

test('interpolateVariables substitutes in a single pass', () => {
    assert.equal(interpolateVariables('echo $A $B', { A: '$B', B: 'x' }), `echo '$B' x`);
    assert.equal(interpolateVariables('echo $A1', { A: 'x' }), 'echo $A1');
});
