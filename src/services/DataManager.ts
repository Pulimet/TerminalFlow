import * as vscode from 'vscode';
import * as path from 'path';
import * as os from 'os';
import { CommandService, Command } from './CommandService';
import { FlowService, Flow } from './FlowService';

export { Command, Flow };

const CHANGE_DEBOUNCE_MS = 75;

export class DataManager implements vscode.Disposable {
    public readonly commandService: CommandService;
    public readonly flowService: FlowService;
    private _onDidChangeData = new vscode.EventEmitter<void>();
    public readonly onDidChangeData = this._onDidChangeData.event;
    private disposables: vscode.Disposable[] = [this._onDidChangeData];
    private timer?: NodeJS.Timeout;

    constructor(rootPath: string) {
        const terminalDir = path.join(rootPath, '.terminal');
        const userTerminalDir = path.join(os.homedir(), '.terminal');
        this.commandService = new CommandService(terminalDir, userTerminalDir);
        this.flowService = new FlowService(terminalDir, userTerminalDir);

        this.commandService.onDidChange(() => this.notify());
        this.flowService.onDidChange(() => this.notify());

        this.setupWatcher(terminalDir);
        this.setupWatcher(userTerminalDir);
    }

    private setupWatcher(dir: string) {
        const watcher = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(dir, '*.json'));
        watcher.onDidChange(() => this.notify());
        watcher.onDidCreate(() => this.notify());
        watcher.onDidDelete(() => this.notify());
        this.disposables.push(watcher);
    }

    /** Coalesces bursts of writes and file-system events into a single change event. */
    private notify() {
        if (this.timer) clearTimeout(this.timer);
        this.timer = setTimeout(() => { this.timer = undefined; this._onDidChangeData.fire(); }, CHANGE_DEBOUNCE_MS);
    }

    public async getCommand(id: string): Promise<Command | undefined> {
        return (await this.commandService.getCommands()).find(c => c.id === id);
    }

    public async getFlow(id: string): Promise<Flow | undefined> {
        return (await this.flowService.getFlows()).find(f => f.id === id);
    }

    public getDependentCommandIds(flows: Flow[]): string[] {
        const ids = new Set<string>();
        for (const flow of flows) for (const step of flow.sequence) if (!step.startsWith('__')) ids.add(step);
        return Array.from(ids);
    }

    public dispose() {
        if (this.timer) clearTimeout(this.timer);
        this.disposables.forEach(d => d.dispose());
    }
}
