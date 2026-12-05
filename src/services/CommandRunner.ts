import * as vscode from 'vscode';
import * as path from 'path';
import { DataManager } from './DataManager';
import { TerminalService } from './TerminalService';
import { TrustService } from './TrustService';
import { RunTracker } from './RunTracker';
import { Command, DetectedCommand, Variables } from '../shared/types';
import { parseVariables } from '../shared/variables';
import { getEchoCommand, resolveSpecialCommand } from '../utils/commandUtils';
import { getChainSeparator, interpolateVariables, wrapWithCwdEnv } from '../utils/shell';
import { promptVariables } from '../utils/variablePrompt';

export type DetectedLookup = (id: string) => DetectedCommand | undefined;

const config = () => vscode.workspace.getConfiguration('terminalFlow');

/** Asks before running a command marked dangerous. */
export async function confirmDangerous(title: string, text: string): Promise<boolean> {
    const choice = await vscode.window.showWarningMessage(`Run "${title}"?`, { modal: true, detail: `This command is marked dangerous:\n\n${text}` }, 'Run');
    return choice === 'Run';
}

export class CommandRunner {
    constructor(
        private dataManager: DataManager,
        private terminalService: TerminalService,
        private trust: TrustService,
        private tracker?: RunTracker,
        private findDetected: DetectedLookup = () => undefined,
        private rootPath: string = ''
    ) { }

    /** Finds a saved command, or an auto-detected one. */
    public async findCommand(commandId: string): Promise<Command | DetectedCommand | undefined> {
        return (await this.dataManager.getCommand(commandId)) || this.findDetected(commandId);
    }

    private cwdOf(command: Command) {
        const cwd = command.cwd?.trim();
        return cwd && this.rootPath && !path.isAbsolute(cwd) ? path.join(this.rootPath, cwd) : cwd || undefined;
    }

    /** Command text with variables, cwd and env applied, or undefined (after notifying the user) on failure. */
    private buildLine(command: Command, variables?: Variables): string | undefined {
        try {
            const shell = this.terminalService.shell;
            return wrapWithCwdEnv(interpolateVariables(command.command, variables, shell), this.cwdOf(command), command.env, shell);
        } catch (error) {
            vscode.window.showErrorMessage(`Terminal Flow: ${(error as Error).message}`);
            return undefined;
        }
    }

    /** Returns the command text with variables applied, or undefined (after notifying the user) on failure. */
    public async resolveText(commandId: string, variables?: Variables): Promise<string | undefined> {
        const command = await this.findCommand(commandId);
        if (!command) { vscode.window.showErrorMessage(`Command not found: ${commandId}`); return undefined; }
        return this.buildLine(command, variables);
    }

    /**
     * Runs a command. When `variables` is undefined and the command uses variables, the user is
     * prompted for them (e.g. from the command palette or a keybinding).
     */
    public async runCommand(commandId: string, variables?: Variables) {
        const command = await this.findCommand(commandId);
        if (!command) { vscode.window.showErrorMessage(`Command not found: ${commandId}`); return; }
        const key = `cmd:${command.id}`;
        if (!await this.trust.ensure([{ key, label: command.title, text: command.command, source: command.source }])) return;

        if (variables === undefined && parseVariables(command.command).length) {
            variables = await promptVariables(command.command, this.rootPath, this.tracker?.variablesFor(key));
            if (variables === undefined) return;
        }

        if ('taskLabel' in command && command.taskLabel) return this.runTask(command, variables);

        const text = this.buildLine(command, variables);
        if (text === undefined) return;
        if (command.dangerous && !await confirmDangerous(command.title, text)) return;

        const shell = this.terminalService.shell;
        const { terminal, isNew } = command.runInNewTerminal
            ? { terminal: this.terminalService.createNewTerminal(`Terminal Flow: ${command.title}`), isNew: true }
            : this.terminalService.getTerminal();

        terminal.show();
        if (isNew) await this.terminalService.waitUntilReady(terminal);
        const line = config().get<boolean>('printCommandTitle', true) ? `${getEchoCommand(command.title, shell)}${getChainSeparator(shell)}${text}` : text;

        const run = this.tracker?.start('command', command.id, command.title, undefined, variables);
        if (run) run.terminal = terminal;
        const result = await this.terminalService.runSteps(terminal, [line], { separator: getChainSeparator(shell), isCancelled: () => !!run?.cancelled });
        run?.finish(result.status, result.exitCode);
    }

    /** Runs a `.vscode/tasks.json` entry through the tasks API so its problem matchers apply. */
    private async runTask(command: DetectedCommand, variables?: Variables) {
        const tasks = await vscode.tasks.fetchTasks();
        const task = tasks.find(t => t.name === command.taskLabel && t.source === 'Workspace') || tasks.find(t => t.name === command.taskLabel);
        if (!task) { vscode.window.showErrorMessage(`Task not found: ${command.taskLabel}`); return; }
        const run = this.tracker?.start('command', command.id, command.title, undefined, variables);
        const execution = await vscode.tasks.executeTask(task);
        if (!run) return;
        const sub = vscode.tasks.onDidEndTaskProcess(e => {
            if (e.execution !== execution) return;
            sub.dispose();
            run.finish(e.exitCode === undefined ? 'unknown' : e.exitCode === 0 ? 'success' : 'failed', e.exitCode);
        });
    }

    /** Resolves a flow step id (special step or command id) into a shell line, or null if not found. */
    public async resolveCommand(cmdId: string, shouldPrintTitle: boolean): Promise<string | null> {
        const shell = this.terminalService.shell;
        const special = resolveSpecialCommand(cmdId, shell);
        if (special) return special;

        const cmd = await this.findCommand(cmdId);
        if (!cmd) return null;
        const text = wrapWithCwdEnv(interpolateVariables(cmd.command, undefined, shell), this.cwdOf(cmd), cmd.env, shell);
        return shouldPrintTitle ? `${getEchoCommand(cmd.title, shell)}${getChainSeparator(shell)}${text}` : text;
    }
}
