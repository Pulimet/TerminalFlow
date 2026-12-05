import { ShellKind, getChainSeparator, getEchoCommand as echoTitle, getPlainEcho, getSleepCommand } from './shell';

/**
 * Generates a shell command to print a title in cyan, without evaluating the title.
 */
export function getEchoCommand(title: string, shell: ShellKind = 'posix'): string {
    return echoTitle(title, shell);
}

/**
 * Resolves special commands like sleep or echo.
 * @returns The resolved shell command or null if not a special command.
 */
export function resolveSpecialCommand(cmdId: string, shell: ShellKind = 'posix'): string | null {
    if (cmdId.startsWith('__sleep:')) {
        const ms = parseInt(cmdId.slice('__sleep:'.length), 10);
        if (!isNaN(ms) && ms > 0) return [getPlainEcho(`Sleeping ${ms}ms...`, shell), getSleepCommand(ms, shell)].join(getChainSeparator(shell));
        return null;
    }
    if (cmdId.startsWith('__echo:')) return getPlainEcho(cmdId.slice('__echo:'.length), shell);
    if (cmdId.startsWith('__cmd:')) {
        const text = cmdId.slice('__cmd:'.length).trim();
        return text || null;
    }
    return null;
}
