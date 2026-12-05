import * as vscode from 'vscode';
import { DataManager } from './DataManager';
import { TerminalService } from './TerminalService';
import { TrustService } from './TrustService';
import { Variables } from '../shared/types';
import { getEchoCommand, resolveSpecialCommand } from '../utils/commandUtils';
import { getChainSeparator, interpolateVariables } from '../utils/shell';

export class CommandRunner {
    constructor(
        private dataManager: DataManager,
        private terminalService: TerminalService,
        private trust: TrustService
    ) { }

    /** Returns the command text with variables applied, or undefined (after notifying the user) on failure. */
    public async resolveText(commandId: string, variables?: Variables): Promise<string | undefined> {
        const command = await this.dataManager.getCommand(commandId);
        if (!command) { vscode.window.showErrorMessage(`Command not found: ${commandId}`); return undefined; }
        try {
            return interpolateVariables(command.command, variables, this.terminalService.shell);
        } catch (error) {
            vscode.window.showErrorMessage(`Terminal Flow: ${(error as Error).message}`);
            return undefined;
        }
    }

    public async runCommand(commandId: string, variables?: Variables) {
        const command = await this.dataManager.getCommand(commandId);
        if (!command) { vscode.window.showErrorMessage(`Command not found: ${commandId}`); return; }
        if (!await this.trust.ensure([{ key: `cmd:${command.id}`, label: command.title, text: command.command, source: command.source }])) return;

        const text = await this.resolveText(commandId, variables);
        if (text === undefined) return;

        const shell = this.terminalService.shell;
        const shouldPrintTitle = vscode.workspace.getConfiguration('terminalFlow').get<boolean>('printCommandTitle', true);

        const { terminal, isNew } = command.runInNewTerminal
            ? { terminal: this.terminalService.createNewTerminal(`Terminal Flow: ${command.title}`), isNew: true }
            : this.terminalService.getTerminal();

        terminal.show();
        if (isNew) await this.terminalService.waitUntilReady(terminal);
        this.terminalService.send(terminal, shouldPrintTitle ? `${getEchoCommand(command.title, shell)}${getChainSeparator(shell)}${text}` : text);
    }

    /** Resolves a flow step id (special step or command id) into a shell line, or null if not found. */
    public async resolveCommand(cmdId: string, shouldPrintTitle: boolean): Promise<string | null> {
        const shell = this.terminalService.shell;
        const special = resolveSpecialCommand(cmdId, shell);
        if (special) return special;

        const cmd = await this.dataManager.getCommand(cmdId);
        if (!cmd) return null;
        return shouldPrintTitle ? `${getEchoCommand(cmd.title, shell)}${getChainSeparator(shell)}${cmd.command}` : cmd.command;
    }
}
