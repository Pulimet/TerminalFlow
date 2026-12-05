import * as vscode from 'vscode';
import { DataManager } from './DataManager';
import { CommandRunner } from './CommandRunner';
import { TerminalService } from './TerminalService';
import { Runnable, TrustService } from './TrustService';
import { Command } from '../shared/types';
import { getEchoCommand, resolveSpecialCommand } from '../utils/commandUtils';
import { getChainSeparator } from '../utils/shell';

export class FlowRunner {
    constructor(
        private dataManager: DataManager,
        private terminalService: TerminalService,
        private commandRunner: CommandRunner,
        private trust: TrustService
    ) { }

    public async runFlow(flowId: string, fromIndex?: number) {
        const flow = await this.dataManager.getFlow(flowId);
        if (!flow) { vscode.window.showErrorMessage(`Flow not found: ${flowId}`); return; }
        if (!flow.sequence || flow.sequence.length === 0) { vscode.window.showWarningMessage(`Flow ${flow.title} is empty.`); return; }

        const sequenceToRun = fromIndex !== undefined ? flow.sequence.slice(fromIndex) : flow.sequence;
        const commands = new Map<string, Command>();
        for (const id of sequenceToRun) {
            if (id.startsWith('__')) continue;
            const cmd = await this.dataManager.getCommand(id);
            if (cmd) commands.set(id, cmd);
        }

        const customSteps = sequenceToRun.filter(s => s.startsWith('__cmd:')).join('\n');
        const runnables: Runnable[] = [...commands.values()].map(c => ({ key: `cmd:${c.id}`, label: c.title, text: c.command, source: c.source }));
        if (customSteps) runnables.push({ key: `flow:${flow.id}`, label: `${flow.title} (custom steps)`, text: customSteps, source: flow.source });
        if (!await this.trust.ensure(runnables)) return;

        const shouldPrintTitle = vscode.workspace.getConfiguration('terminalFlow').get<boolean>('printCommandTitle', true);
        const { terminal: baseTerminal, isNew } = flow.runInNewTerminal
            ? { terminal: this.terminalService.createNewTerminal(`Terminal Flow: ${flow.title}`), isNew: true }
            : this.terminalService.getTerminal();

        baseTerminal.show();
        if (isNew) await this.terminalService.waitUntilReady(baseTerminal);
        await this.runSequence(sequenceToRun, commands, shouldPrintTitle, baseTerminal);
    }

    private async runSequence(sequence: string[], commands: Map<string, Command>, shouldPrintTitle: boolean, baseTerminal: vscode.Terminal) {
        const shell = this.terminalService.shell;
        const sep = getChainSeparator(shell);
        const withTitle = (c: Command) => shouldPrintTitle ? `${getEchoCommand(c.title, shell)}${sep}${c.command}` : c.command;
        let buffer: string[] = [];

        for (const cmdId of sequence) {
            if (resolveSpecialCommand(cmdId, shell)) {
                const line = await this.commandRunner.resolveCommand(cmdId, shouldPrintTitle);
                if (line) buffer.push(line);
                continue;
            }

            const command = commands.get(cmdId);
            if (!command) { vscode.window.showWarningMessage(`Command ${cmdId} in flow not found.`); continue; }

            if (!command.runInNewTerminal) { buffer.push(withTitle(command)); continue; }

            if (buffer.length > 0) {
                if (!await this.terminalService.runSequence(baseTerminal, buffer, sep)) return;
                buffer = [];
            }
            const terminal = this.terminalService.createNewTerminal(`Terminal Flow: ${command.title}`);
            terminal.show();
            await this.terminalService.waitUntilReady(terminal);
            this.terminalService.send(terminal, withTitle(command));
        }
        await this.terminalService.runSequence(baseTerminal, buffer, sep);
    }
}
