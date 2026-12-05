import * as vscode from 'vscode';
import { RunTracker } from './RunTracker';
import { RunRecord } from '../shared/types';

const LONG_RUN_MS = 10_000;
const STATUS_ICON: Record<string, string> = { success: '$(pass)', failed: '$(error)', cancelled: '$(circle-slash)', unknown: '$(check)' };

export const formatDuration = (ms = 0) => ms < 1000 ? `${ms}ms` : ms < 60_000 ? `${(ms / 1000).toFixed(1)}s` : `${Math.floor(ms / 60_000)}m ${Math.round((ms % 60_000) / 1000)}s`;

/** Status bar entry showing the active run or the last result, plus completion notifications. */
export class StatusBarController implements vscode.Disposable {
    private item: vscode.StatusBarItem;
    private last: RunRecord | undefined;
    private disposables: vscode.Disposable[] = [];

    constructor(private tracker: RunTracker, private rerun: (record: RunRecord) => void) {
        this.item = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 50);
        this.last = tracker.history[0];
        this.disposables.push(this.item,
            tracker.onDidChange(finished => { if (finished) { this.last = finished; this.notify(finished); } this.update(); }),
            vscode.workspace.onDidChangeConfiguration(e => { if (e.affectsConfiguration('terminalFlow.statusBar')) this.update(); }));
        this.update();
    }

    private update() {
        if (!vscode.workspace.getConfiguration('terminalFlow').get<boolean>('statusBar.enabled', true)) { this.item.hide(); return; }
        const running = Object.values(this.tracker.runs);
        if (running.length) {
            this.item.text = `$(loading~spin) ${running[0].title}${running.length > 1 ? ` +${running.length - 1}` : ''}`;
            this.item.tooltip = 'Terminal Flow: click to stop';
            this.item.command = { title: 'Stop', command: 'terminal-flow.cancelRun', arguments: [running[0].key] };
            this.item.backgroundColor = undefined;
        } else if (this.last) {
            const l = this.last;
            this.item.text = `${STATUS_ICON[l.status] || '$(play)'} ${l.title}`;
            this.item.tooltip = `Terminal Flow: ${l.title} ${l.status}${l.exitCode ? ` (exit ${l.exitCode})` : ''} in ${formatDuration(l.durationMs)}. Click to run again.`;
            this.item.command = { title: 'Run again', command: 'terminal-flow.rerunLast' };
            this.item.backgroundColor = l.status === 'failed' ? new vscode.ThemeColor('statusBarItem.errorBackground') : undefined;
        } else {
            this.item.text = '$(play) Terminal Flow';
            this.item.tooltip = 'Search and run a command or flow';
            this.item.command = 'terminal-flow.searchAndRun';
            this.item.backgroundColor = undefined;
        }
        this.item.show();
    }

    public get lastRun() { return this.last; }

    private async notify(r: RunRecord) {
        const mode = vscode.workspace.getConfiguration('terminalFlow').get<string>('notifyOnCompletion', 'long');
        if (mode === 'off' || r.status === 'cancelled' || (mode === 'long' && (r.durationMs || 0) < LONG_RUN_MS)) return;
        const text = `${r.title} ${r.status === 'failed' ? `failed${r.exitCode ? ` (exit ${r.exitCode})` : ''}` : 'finished'} in ${formatDuration(r.durationMs)}.`;
        const show = r.status === 'failed' ? vscode.window.showErrorMessage : vscode.window.showInformationMessage;
        if (await show(`Terminal Flow: ${text}`, 'Run again') === 'Run again') this.rerun(r);
    }

    public dispose() { this.disposables.forEach(d => d.dispose()); }
}
