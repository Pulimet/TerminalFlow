import * as vscode from 'vscode';
import { createHash } from 'crypto';
import { Scope } from '../shared/types';

export interface Runnable { key: string; label: string; text: string; source?: Scope; }

const STATE_KEY = 'terminal-flow.approved';
const hash = (text: string) => createHash('sha256').update(text).digest('hex');

/**
 * Guards execution of workspace-defined commands. Content of `.terminal/*.json` can come from
 * a cloned repository, so unknown or modified entries must be approved by the user first.
 */
export class TrustService {
    constructor(private memento: vscode.Memento) { }

    private get approved(): Record<string, string> { return this.memento.get<Record<string, string>>(STATE_KEY, {}); }

    /** Marks content as approved, e.g. after the user created or imported it through the UI. */
    public async approve(items: Runnable[]) {
        if (!items.length) return;
        const next = { ...this.approved };
        items.forEach(i => { next[i.key] = hash(i.text); });
        await this.memento.update(STATE_KEY, next);
    }

    /** Returns true when every workspace item is trusted or the user approves it now. */
    public async ensure(items: Runnable[]): Promise<boolean> {
        const workspaceItems = items.filter(i => (i.source || 'workspace') === 'workspace');
        if (!workspaceItems.length) return true;
        if (!vscode.workspace.isTrusted) {
            vscode.window.showErrorMessage('Terminal Flow: workspace commands cannot run until you trust this workspace.');
            return false;
        }
        if (!vscode.workspace.getConfiguration('terminalFlow').get<boolean>('requireApprovalForWorkspaceCommands', false)) return true;
        const approved = this.approved;
        const pending = workspaceItems.filter(i => approved[i.key] !== hash(i.text));
        if (!pending.length) return true;

        const preview = pending.slice(0, 5).map(i => `${i.label}: ${i.text.length > 120 ? i.text.slice(0, 120) + '...' : i.text}`).join('\n');
        const more = pending.length > 5 ? `\n...and ${pending.length - 5} more` : '';
        const choice = await vscode.window.showWarningMessage(
            `Run ${pending.length} workspace command(s) from .terminal that you have not approved yet?`,
            { modal: true, detail: `${preview}${more}` }, 'Run and Trust'
        );
        if (choice !== 'Run and Trust') return false;
        await this.approve(pending);
        return true;
    }
}
