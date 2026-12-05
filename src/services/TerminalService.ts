import * as vscode from 'vscode';
import { ShellKind, detectShell } from '../utils/shell';
import { log } from '../utils/logger';

interface ShellExecution { }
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

/** Service for managing VS Code terminals and running commands in them. */
export class TerminalService implements vscode.Disposable {
    private terminals = new Map<string, vscode.Terminal>();
    private disposables: vscode.Disposable[] = [];

    constructor() {
        this.disposables.push(vscode.window.onDidCloseTerminal(closed => {
            for (const [name, term] of this.terminals) if (term === closed) this.terminals.delete(name);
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
        if (!commands.length) return true;
        const integration = getIntegration(terminal);
        const onEnd = windowApi.onDidEndTerminalShellExecution;
        if (!integration || !onEnd) { terminal.sendText(commands.join(chainSeparator)); return true; }

        for (const command of commands) {
            const execution = integration.executeCommand(command);
            const exitCode = await new Promise<number | undefined>(resolve => {
                const subs: vscode.Disposable[] = [];
                const finish = (code: number | undefined) => { subs.forEach(s => s.dispose()); resolve(code); };
                subs.push(onEnd(e => { if (e.execution === execution) finish(e.exitCode); }));
                subs.push(vscode.window.onDidCloseTerminal(t => { if (t === terminal) finish(undefined); }));
            });
            if (exitCode !== undefined && exitCode !== 0) {
                log.info(`Step failed with exit code ${exitCode}: ${command}`);
                vscode.window.showWarningMessage(`Terminal Flow: a step failed (exit code ${exitCode}); remaining steps were skipped.`);
                return false;
            }
        }
        return true;
    }

    public dispose() {
        this.disposables.forEach(d => d.dispose());
        this.terminals.forEach(t => t.dispose());
        this.terminals.clear();
    }
}
