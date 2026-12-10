import * as vscode from 'vscode';
import { DataManager } from './DataManager';
import { CommandRunner, confirmDangerous } from './CommandRunner';
import { TerminalService } from './TerminalService';
import { Runnable, TrustService } from './TrustService';
import { RunHandle, RunTracker } from './RunTracker';
import { Command, Flow, RunStatus } from '../shared/types';
import { resolveSpecialCommand } from '../utils/commandUtils';
import { getChainSeparator, getSequenceSeparator } from '../utils/shell';

export const CONFIRM_PREFIX = '__confirm:';

interface Step { index: number; line: string; }

export class FlowRunner {
    constructor(
        private dataManager: DataManager,
        private terminalService: TerminalService,
        private commandRunner: CommandRunner,
        private trust: TrustService,
        private tracker?: RunTracker
    ) { }

    public async runFlow(flowId: string, fromIndex?: number, only = false) {
        const flow = await this.dataManager.getFlow(flowId);
        if (!flow) { vscode.window.showErrorMessage(`Flow not found: ${flowId}`); return; }
        if (!flow.sequence || flow.sequence.length === 0) { vscode.window.showWarningMessage(`Flow ${flow.title} is empty.`); return; }

        const start = Math.max(0, Math.min(fromIndex ?? 0, flow.sequence.length - 1));
        const steps = flow.sequence.map((id, index) => ({ id, index })).slice(start, only ? start + 1 : undefined);
        const commands = new Map<string, Command>();
        for (const { id } of steps) {
            if (id.startsWith('__')) continue;
            const cmd = await this.commandRunner.findCommand(id);
            if (cmd) commands.set(id, cmd);
        }

        const customSteps = steps.filter(s => s.id.startsWith('__cmd:')).map(s => s.id).join('\n');
        const runnables: Runnable[] = [...commands.values()].map(c => ({ key: `cmd:${c.id}`, label: c.title, text: c.command, source: c.source }));
        if (customSteps) runnables.push({ key: `flow:${flow.id}`, label: `${flow.title} (custom steps)`, text: customSteps, source: flow.source });
        if (!await this.trust.ensure(runnables)) return;

        const dangerous = [...commands.values()].filter(c => c.dangerous);
        if (dangerous.length && !await confirmDangerous(flow.title, dangerous.map(c => `${c.title}: ${c.command}`).join('\n'))) return;

        const { terminal, isNew } = flow.runInNewTerminal
            ? { terminal: this.terminalService.createNewTerminal(`Terminal Flow: ${flow.title}`), isNew: true }
            : this.terminalService.getTerminal();

        terminal.show();
        if (isNew) await this.terminalService.waitUntilReady(terminal);

        const run = this.tracker?.start('flow', flow.id, flow.title, flow.sequence.length);
        if (run) run.terminal = terminal;
        const result = await this.runSteps(flow, steps, commands, terminal, run);
        run?.finish(result.status, result.exitCode);
    }

    private async runSteps(flow: Flow, steps: { id: string; index: number }[], commands: Map<string, Command>, baseTerminal: vscode.Terminal, run?: RunHandle) {
        const shell = this.terminalService.shell;
        const shouldPrintTitle = vscode.workspace.getConfiguration('terminalFlow').get<boolean>('printCommandTitle', true);
        const sep = flow.continueOnError ? getSequenceSeparator(shell) : getChainSeparator(shell);
        const mark = (index: number, status: RunStatus) => run?.step(index, status);
        let buffer: Step[] = [];
        let failed: { status: RunStatus; exitCode?: number } | undefined;
        let unknown = false;

        /** Runs buffered steps; returns a final result when the flow must stop. */
        const flush = async () => {
            if (!buffer.length) return undefined;
            const batch = buffer;
            buffer = [];
            const result = await this.terminalService.runSteps(baseTerminal, batch.map(b => b.line), {
                separator: sep,
                continueOnError: flow.continueOnError,
                retries: flow.retries,
                onStep: (i, status) => mark(batch[i].index, status),
                isCancelled: () => !!run?.cancelled
            });
            if (result.status === 'unknown') unknown = true;
            if (result.status === 'cancelled') return result;
            if (result.status === 'failed') {
                failed = failed || result;
                if (!flow.continueOnError) {
                    vscode.window.showWarningMessage(`Flow "${flow.title}" stopped: step failed${result.exitCode !== undefined ? ` (exit code ${result.exitCode})` : ''}.`);
                    return result;
                }
            }
            return undefined;
        };

        for (const { id, index } of steps) {
            if (run?.cancelled) return { status: 'cancelled' as RunStatus };
            if (id.startsWith(CONFIRM_PREFIX)) {
                const stop = await flush();
                if (stop) return stop;
                mark(index, 'running');
                const message = id.slice(CONFIRM_PREFIX.length).trim() || 'Continue the flow?';
                const ok = await vscode.window.showInformationMessage(message, { modal: true, detail: `Flow: ${flow.title}` }, 'Continue');
                if (ok !== 'Continue') { mark(index, 'cancelled'); return { status: 'cancelled' as RunStatus }; }
                mark(index, 'success');
                continue;
            }

            if (resolveSpecialCommand(id, shell)) {
                const line = await this.commandRunner.resolveCommand(id, shouldPrintTitle);
                if (line) buffer.push({ index, line });
                continue;
            }

            const command = commands.get(id);
            if (!command) { vscode.window.showWarningMessage(`Command ${id} in flow not found.`); mark(index, 'failed'); continue; }
            const line = await this.commandRunner.resolveCommand(id, shouldPrintTitle);
            if (!line) continue;

            if (!command.runInNewTerminal) { buffer.push({ index, line }); continue; }

            const stop = await flush();
            if (stop) return stop;
            const terminal = this.terminalService.createNewTerminal(`Terminal Flow: ${command.title}`);
            terminal.show();
            await this.terminalService.waitUntilReady(terminal);
            this.terminalService.send(terminal, line);
            mark(index, 'unknown');
            unknown = true;
        }
        const stop = await flush();
        if (stop) return stop;
        if (failed) return failed;
        return { status: (unknown ? 'unknown' : 'success') as RunStatus, exitCode: unknown ? undefined : 0 };
    }
}
