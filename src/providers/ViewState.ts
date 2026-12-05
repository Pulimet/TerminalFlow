import * as vscode from 'vscode';
import { Scope, Tab } from '../shared/types';

/** Holds the scope/tab selected in the view and pinned items, persisted in workspace state. */
export class ViewState {
    public scope: Scope;
    public tab: Tab;
    public pinned: string[];

    constructor(private memento: vscode.Memento) {
        this.scope = memento.get<Scope>('terminal-flow.scope', 'workspace');
        this.tab = memento.get<Tab>('terminal-flow.tab', 'commands');
        this.pinned = memento.get<string[]>('terminal-flow.pinned', []);
    }

    public async setScope(scope: Scope) { this.scope = scope; await this.memento.update('terminal-flow.scope', scope); }
    public async setTab(tab: Tab) { this.tab = tab; await this.memento.update('terminal-flow.tab', tab); }
    public async togglePin(key: string) {
        this.pinned = this.pinned.includes(key) ? this.pinned.filter(k => k !== key) : [...this.pinned, key];
        await this.memento.update('terminal-flow.pinned', this.pinned);
    }
}
