import * as vscode from 'vscode';
import { ShellKind, detectShell } from '../utils/shell';
import { log } from '../utils/logger';
import { RunStatus } from '../shared/types';

interface ShellExecution { commandLine?: { value?: string } }
interface ShellIntegration { executeCommand(commandLine: string): ShellExecution; }
interface ShellEndEvent { execution: ShellExecution; exitCode: number | undefined; }
interface ShellIntegrationChange { terminal: vscode.Terminal; }

// Shell integration APIs require VS Code 1.93+, but the extension supports older versions.
type TerminalApi = {
    onDidEndTerminalShellExecution?: vscode.Event<ShellEndEvent>;
    onDidChangeTerminalShellIntegration?: vscode.Event<ShellIntegrationChange>;
};
const windowApi = vscode.window as unknown as TerminalApi;
const getIntegration = (t: vscode.Terminal) => (t as unknown as { shellIntegration?: ShellIntegration }).shellIntegration;

export interface StepOptions {
    /** Used to chain the commands when shell integration is unavailable. */
    separator: string;
    continueOnError?: boolean;
    /** Extra attempts for a failed step. */
    retries?: number;
    onStep?: (index: number, status: RunStatus, exitCode?: number) => void;
    isCancelled?: () => boolean;
}

export interface StepsResult { status: RunStatus; exitCode?: number; }

/** True when exit codes can be observed (VS Code 1.93+ with shell integration active). */
export const canTrackExitCodes = (t: vscode.Terminal) => !!getIntegration(t) && !!windowApi.onDidEndTerminalShellExecution;

/** Service for managing VS Code terminals and running commands in them. */
export class TerminalService implements vscode.Disposable {
    private terminals = new Map<string, vscode.Terminal>();
    private disposables: vscode.Disposable[] = [];
    private ownLines = new Set<string>();
    /** Last command line the user ran in any terminal (needs shell integration). */
    public lastUserCommand: string | undefined;

    constructor() {
        this.disposables.push(vscode.window.onDidCloseTerminal(closed => {
            for (const [name, term] of this.terminals) if (term === closed) this.terminals.delete(name);
        }));
        const onEnd = windowApi.onDidEndTerminalShellExecution;
        if (onEnd) this.disposables.push(onEnd(e => {
            const line = e.execution.commandLine?.value?.trim();
            if (!line) return;
            if (this.ownLines.delete(line)) return;
            this.lastUserCommand = line;
        }));
    }

    public getTerminal(name: string = 'Terminal Flow'): { terminal: vscode.Terminal, isNew: boolean } {
        const existing = this.terminals.get(name);
        if (existing && existing.exitStatus === undefined) return { terminal: existing, isNew: false };
        const terminal = vscode.window.createTerminal(name);
        this.terminals.set(name, terminal);
        return { terminal, isNew: true };
    }

    public createNewTerminal(name: string): vscode.Terminal {
        return vscode.window.createTerminal(name);
    }

    public get shell(): ShellKind { return detectShell(vscode.env.shell); }

    /** Resolves when a freshly created terminal can accept input (shell integration or timeout). */
    public async waitUntilReady(terminal: vscode.Terminal): Promise<void> {
        const maxWait = vscode.workspace.getConfiguration('terminalFlow').get<number>('newTerminalDelay', 1500);
        if (getIntegration(terminal) || maxWait <= 0) return;
        const onChange = windowApi.onDidChangeTerminalShellIntegration;
        await new Promise<void>(resolve => {
            const timer = setTimeout(done, maxWait);
            const sub = onChange?.(e => { if (e.terminal === terminal) done(); });
            function done() { clearTimeout(timer); sub?.dispose(); resolve(); }
        });
    }

    public send(terminal: vscode.Terminal, commandLine: string) { terminal.sendText(commandLine); }

    /**
     * Runs commands one by one when shell integration is available (stopping on failure),
     * otherwise sends them as one chained line.
     * @returns false if a step failed.
     */
    public async runSequence(terminal: vscode.Terminal, commands: string[], chainSeparator: string): Promise<boolean> {
        return (await this.runSteps(terminal, commands, { separator: chainSeparator })).status !== 'failed';
    }

    /** Sends Ctrl+C to interrupt the command running in the terminal. */
    public interrupt(terminal: vscode.Terminal) { terminal.sendText('\x03', false); }

    private async executeOnce(terminal: vscode.Terminal, integration: ShellIntegration, onEnd: vscode.Event<ShellEndEvent>, command: string) {
        this.ownLines.add(command.trim());
        const execution = integration.executeCommand(command);
        return new Promise<number | undefined>(resolve => {
            const subs: vscode.Disposable[] = [];
            const finish = (code: number | undefined) => { subs.forEach(s => s.dispose()); resolve(code); };
            subs.push(onEnd(e => { if (e.execution === execution) finish(e.exitCode); }));
            subs.push(vscode.window.onDidCloseTerminal(t => { if (t === terminal) finish(undefined); }));
        });
    }

    /**
     * Runs steps and reports per-step status. Without shell integration the steps are chained
     * into one line and their status is `unknown`.
     */
    public async runSteps(terminal: vscode.Terminal, commands: string[], opts: StepOptions): Promise<StepsResult> {
        if (!commands.length) return { status: 'success' };
        const integration = getIntegration(terminal);
        const onEnd = windowApi.onDidEndTerminalShellExecution;
        if (!integration || !onEnd) {
            terminal.sendText(commands.join(opts.separator));
            commands.forEach((_, i) => opts.onStep?.(i, 'unknown'));
            return { status: 'unknown' };
        }

        let failed: StepsResult | undefined;
        let unknown = false;
        for (let i = 0; i < commands.length; i++) {
            if (opts.isCancelled?.()) return { status: 'cancelled' };
            opts.onStep?.(i, 'running');
            let exitCode: number | undefined;
            for (let attempt = 0; attempt <= (opts.retries || 0); attempt++) {
                if (attempt > 0) log.info(`Retrying (${attempt}/${opts.retries}): ${commands[i]}`);
                exitCode = await this.executeOnce(terminal, integration, onEnd, commands[i]);
                if (!exitCode || opts.isCancelled?.()) break;
            }
            if (opts.isCancelled?.()) { opts.onStep?.(i, 'cancelled', exitCode); return { status: 'cancelled', exitCode }; }
            if (exitCode === undefined) { unknown = true; opts.onStep?.(i, 'unknown'); continue; }
            if (exitCode === 0) { opts.onStep?.(i, 'success', 0); continue; }
            opts.onStep?.(i, 'failed', exitCode);
            log.info(`Step failed with exit code ${exitCode}: ${commands[i]}`);
            failed = failed || { status: 'failed', exitCode };
            if (!opts.continueOnError) {
                if (commands.length > 1) vscode.window.showWarningMessage(`Terminal Flow: a step failed (exit code ${exitCode}); remaining steps were skipped.`);
                return failed;
            }
        }
        return failed || { status: unknown ? 'unknown' : 'success', exitCode: unknown ? undefined : 0 };
    }

    public dispose() {
        this.disposables.forEach(d => d.dispose());
        this.terminals.forEach(t => t.dispose());
        this.terminals.clear();
    }
}
