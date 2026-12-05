import * as vscode from 'vscode';
import { DataManager } from './DataManager';
import { DetectionService } from './DetectionService';
import { matchesQuery } from '../shared/search';

// The chat API needs VS Code 1.90+, so it is accessed through a loose type and feature-detected.
interface ChatStream { markdown(text: string): void; button(cmd: { command: string; title: string; arguments?: unknown[] }): void; }
interface ChatRequest { prompt: string; command?: string; }
type ChatApi = { createChatParticipant?: (id: string, handler: (req: ChatRequest, ctx: unknown, stream: ChatStream) => Promise<void>) => vscode.Disposable & { iconPath?: unknown } };

const escapeMd = (s: string) => s.replace(/([\\`*_{}[\]()#+\-.!|<>])/g, '\\$1');

/** Registers `@terminalflow` with `/list` and `/run` (plain search, no language model). */
export function registerChatParticipant(context: vscode.ExtensionContext, dataManager: DataManager, detection: DetectionService): vscode.Disposable | undefined {
    const chat = (vscode as unknown as { chat?: ChatApi }).chat;
    if (!chat?.createChatParticipant) return undefined;
    const participant = chat.createChatParticipant('terminal-flow.chat', async (request, _ctx, stream) => {
        const query = request.prompt.trim();
        const commands = [...await dataManager.commandService.getCommands(), ...detection.commands];
        const flows = await dataManager.flowService.getFlows();
        const items = [
            ...commands.map(c => ({ kind: 'command' as const, id: c.id, title: c.title, detail: c.command, tags: c.tags, text: `${c.description} ${c.command}` })),
            ...flows.map(f => ({ kind: 'flow' as const, id: f.id, title: f.title, detail: `${f.sequence.length} steps`, tags: f.tags, text: f.description }))
        ].filter(i => !query || matchesQuery(i, query));

        if (!items.length) { stream.markdown(query ? `No commands or flows match "${escapeMd(query)}".` : 'No commands or flows yet.'); return; }
        if (request.command === 'run' && items.length > 0) {
            const top = items[0];
            stream.markdown(`Best match: **${escapeMd(top.title)}** (${top.kind}).\n\n`);
            stream.button({ command: top.kind === 'command' ? 'terminal-flow.runCommand' : 'terminal-flow.runFlow', title: `Run ${top.title}`, arguments: [top.id] });
            return;
        }
        stream.markdown(items.slice(0, 20).map(i => `- **${escapeMd(i.title)}** (${i.kind}): \`${i.detail.replace(/`/g, "'").slice(0, 120)}\``).join('\n') + '\n\n');
        if (items.length > 20) stream.markdown(`...and ${items.length - 20} more.\n\n`);
        for (const i of items.slice(0, 3)) stream.button({ command: i.kind === 'command' ? 'terminal-flow.runCommand' : 'terminal-flow.runFlow', title: `Run ${i.title}`, arguments: [i.id] });
    });
    participant.iconPath = vscode.Uri.joinPath(context.extensionUri, 'icon.png');
    return participant;
}
