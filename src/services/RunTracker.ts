import * as vscode from 'vscode';
import { RunKind, RunRecord, RunStatus, Variables } from '../shared/types';

const HISTORY_KEY = 'terminalFlow.history';
const MAX_HISTORY = 50;

export interface RunHandle {
    readonly key: string;
    readonly cancelled: boolean;
    terminal?: vscode.Terminal;
    step(index: number, status: RunStatus): void;
    finish(status: RunStatus, exitCode?: number): void;
}

/** Tracks active runs and keeps a persisted history of finished ones. */
export class RunTracker implements vscode.Disposable {
    private active = new Map<string, RunRecord>();
    private handles = new Map<string, { cancelled: boolean; terminal?: vscode.Terminal }>();
    private lastVariables = new Map<string, Variables | undefined>();
    private emitter = new vscode.EventEmitter<RunRecord | undefined>();
    /** Fires on every change; the argument is the record that just finished, if any. */
    public readonly onDidChange = this.emitter.event;

    constructor(private state: vscode.Memento, private now: () => number = Date.now) { }

    public get runs(): Record<string, RunRecord> { return Object.fromEntries(this.active); }

    public get history(): RunRecord[] { return this.state.get<RunRecord[]>(HISTORY_KEY, []); }

    /** Variables from the last run of the key, kept in memory only. */
    public variablesFor(key: string) { return this.lastVariables.get(key); }

    public isRunning(key: string) { return this.active.has(key); }

    public start(kind: RunKind, id: string, title: string, stepCount?: number, variables?: Variables): RunHandle {
        const key = `${kind === 'command' ? 'cmd' : 'flow'}:${id}`;
        this.handles.get(key) && (this.handles.get(key)!.cancelled = true);
        const record: RunRecord = { key, kind, id, title, status: 'running', startedAt: this.now(), ...(stepCount ? { steps: new Array(stepCount).fill(undefined) } : {}) };
        const ctl = { cancelled: false, terminal: undefined as vscode.Terminal | undefined };
        this.active.set(key, record);
        this.handles.set(key, ctl);
        this.lastVariables.set(key, variables);
        this.emitter.fire(undefined);

        let done = false;
        const tracker = this;
        return {
            key,
            get cancelled() { return ctl.cancelled; },
            get terminal() { return ctl.terminal; },
            set terminal(t) { ctl.terminal = t; },
            step(index, status) {
                if (done || !record.steps || index < 0 || index >= record.steps.length) return;
                record.steps[index] = status;
                tracker.emitter.fire(undefined);
            },
            finish(status, exitCode) {
                if (done) return;
                done = true;
                if (ctl.cancelled) status = 'cancelled';
                record.status = status;
                if (exitCode !== undefined) record.exitCode = exitCode;
                record.durationMs = tracker.now() - record.startedAt;
                if (tracker.active.get(key) === record) { tracker.active.delete(key); tracker.handles.delete(key); }
                const history = [{ ...record, steps: record.steps?.slice() }, ...tracker.history].slice(0, MAX_HISTORY);
                void tracker.state.update(HISTORY_KEY, history);
                tracker.emitter.fire(record);
            }
        };
    }

    /** Marks the run cancelled and interrupts its terminal. */
    public cancel(key: string): boolean {
        const ctl = this.handles.get(key);
        if (!ctl) return false;
        ctl.cancelled = true;
        ctl.terminal?.sendText('\x03', false);
        return true;
    }

    public async clearHistory() {
        await this.state.update(HISTORY_KEY, []);
        this.emitter.fire(undefined);
    }

    public dispose() { this.emitter.dispose(); }
}
