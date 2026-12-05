import test from 'node:test';
import assert from 'node:assert/strict';
import {
    detectShell, shellQuote, interpolateVariables, stripControl,
    getEchoCommand as shellEcho, getPlainEcho, getSleepCommand
} from '../utils/shell';
import { getEchoCommand, resolveSpecialCommand } from '../utils/commandUtils';
import { cleanupCategories } from '../utils/categoryUtils';

test('detectShell covers cmd, powershell default on win32 and posix fallback', () => {
    assert.equal(detectShell('C:\\Windows\\System32\\cmd.exe', 'win32'), 'cmd');
    assert.equal(detectShell('cmd', 'win32'), 'cmd');
    assert.equal(detectShell(undefined, 'win32'), 'powershell');
    assert.equal(detectShell(undefined, 'linux'), 'posix');
    assert.equal(detectShell('/usr/bin/pwsh', 'linux'), 'powershell');
});

test('shellQuote escapes per shell', () => {
    assert.equal(shellQuote("it's", 'powershell'), "'it''s'");
    assert.equal(shellQuote('a"b', 'cmd'), '"a""b"');
});

test('interpolateVariables quotes per shell and ignores undefined variables', () => {
    assert.equal(interpolateVariables('echo $A', { A: 'a b' }, 'powershell'), "echo 'a b'");
    assert.equal(interpolateVariables('echo $A', undefined), 'echo $A');
    assert.equal(interpolateVariables('echo $A', {}), 'echo $A');
});

test('stripControl replaces control characters with spaces', () => {
    assert.equal(stripControl('a\nb\tc\u007fd'), 'a b c d');
});

test('echo commands are built per shell without evaluating the title', () => {
    assert.match(shellEcho('hi', 'posix'), /^printf .*'Running: hi'$/);
    assert.equal(shellEcho('hi', 'powershell'), "Write-Host 'Running: hi' -ForegroundColor Cyan");
    assert.equal(shellEcho('a&b|c', 'cmd'), 'echo Running: a b c');
    assert.match(shellEcho("$(rm -rf /)", 'posix'), /'Running: \$\(rm -rf \/\)'$/);
    assert.equal(getEchoCommand('hi', 'powershell'), shellEcho('hi', 'powershell'));
});

test('getPlainEcho builds per shell', () => {
    assert.equal(getPlainEcho('x'), "printf '%s\\n' 'x'");
    assert.equal(getPlainEcho("x'y", 'powershell'), "Write-Host 'x''y'");
    assert.equal(getPlainEcho('a<b', 'cmd'), 'echo a b');
});

test('getSleepCommand builds per shell', () => {
    assert.equal(getSleepCommand(1500), 'sleep 1.5');
    assert.equal(getSleepCommand(500, 'powershell'), 'Start-Sleep -Milliseconds 500');
    assert.equal(getSleepCommand(100, 'cmd'), 'timeout /t 1 /nobreak > nul');
    assert.equal(getSleepCommand(2500, 'cmd'), 'timeout /t 3 /nobreak > nul');
});

test('resolveSpecialCommand handles sleep, echo, cmd and unknown ids', () => {
    assert.equal(resolveSpecialCommand('__sleep:2000'), "printf '%s\\n' 'Sleeping 2000ms...' && sleep 2");
    assert.equal(
        resolveSpecialCommand('__sleep:500', 'powershell'),
        "Write-Host 'Sleeping 500ms...'; Start-Sleep -Milliseconds 500"
    );
    assert.equal(resolveSpecialCommand('__sleep:abc'), null);
    assert.equal(resolveSpecialCommand('__sleep:0'), null);
    assert.equal(resolveSpecialCommand('__sleep:-5'), null);
    assert.equal(resolveSpecialCommand('__echo:hello'), "printf '%s\\n' 'hello'");
    assert.equal(resolveSpecialCommand('__cmd:  ls -la  '), 'ls -la');
    assert.equal(resolveSpecialCommand('__cmd:   '), null);
    assert.equal(resolveSpecialCommand('some-id'), null);
});

test('cleanupCategories returns null when unchanged and filters removed categories', () => {
    const items = [{ category: 'A' }, { category: undefined }];
    assert.equal(cleanupCategories(['A', 'Uncategorized'], items), null);
    assert.deepEqual(cleanupCategories(['A', 'Gone', 'Uncategorized'], items), ['A', 'Uncategorized']);
    assert.deepEqual(cleanupCategories(['A'], []), []);
});
