import * as vscode from 'vscode';
import { DataManager } from '../services/DataManager';
import { CommandRunner } from '../services/CommandRunner';
import { FlowRunner } from '../services/FlowRunner';
import { DetectedCommand, RunRecord } from '../shared/types';

type Item = vscode.QuickPickItem & { type?: 'command' | 'flow', id?: string };

export async function searchAndRun(dataManager: DataManager, commandRunner: CommandRunner, flowRunner: FlowRunner, detected: DetectedCommand[] = [], history: RunRecord[] = []) {
    const commands = await dataManager.commandService.getCommands();
    const flows = await dataManager.flowService.getFlows();
    const tags = (t?: string[]) => t?.length ? ` ${t.map(x => `#${x}`).join(' ')}` : '';

    const all: Item[] = [
        ...commands.map(c => ({ label: `$(terminal) ${c.title}`, description: `${c.category || 'Command'}${tags(c.tags)}`, detail: c.command, type: 'command' as const, id: c.id })),
        ...flows.map(f => ({ label: `$(list-ordered) ${f.title}`, description: `Flow${tags(f.tags)}`, detail: f.description || `${f.sequence.length} steps`, type: 'flow' as const, id: f.id })),
        ...detected.map(c => ({ label: `$(search) ${c.title}`, description: c.category, detail: c.command, type: 'command' as const, id: c.id }))
    ];
    if (all.length === 0) {
        vscode.window.showInformationMessage('No Terminal Flow commands or flows found.');
        return;
    }

    const recentKeys = [...new Set(history.map(h => h.key))].slice(0, 5);
    const keyOf = (i: Item) => `${i.type === 'command' ? 'cmd' : 'flow'}:${i.id}`;
    const recent = recentKeys.map(k => all.find(i => keyOf(i) === k)).filter((i): i is Item => !!i);
    const items: Item[] = recent.length
        ? [{ label: 'Recent', kind: vscode.QuickPickItemKind.Separator }, ...recent, { label: 'All', kind: vscode.QuickPickItemKind.Separator }, ...all.filter(i => !recent.includes(i))]
        : all;

    const selected = await vscode.window.showQuickPick(items, {
        placeHolder: 'Search and run a Terminal Flow command or flow...',
        matchOnDescription: true,
        matchOnDetail: true
    });

    if (selected?.id) {
        if (selected.type === 'command') commandRunner.runCommand(selected.id);
        else flowRunner.runFlow(selected.id);
    }
}
