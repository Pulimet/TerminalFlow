import * as vscode from 'vscode';
import { Scope, Tab } from '../shared/types';

/** Holds the scope/tab selected in the view and persists them in workspace state. */
export class ViewState {
    public scope: Scope;
    public tab: Tab;

    constructor(private memento: vscode.Memento) {
        this.scope = memento.get<Scope>('terminal-flow.scope', 'workspace');
        this.tab = memento.get<Tab>('terminal-flow.tab', 'commands');
    }

    public async setScope(scope: Scope) { this.scope = scope; await this.memento.update('terminal-flow.scope', scope); }
    public async setTab(tab: Tab) { this.tab = tab; await this.memento.update('terminal-flow.tab', tab); }
}
