import { Command } from '../../types';

export interface StepInfo { icon: string; label: string; detail?: string; missing?: boolean; editable?: 'cmd' | 'sleep' | 'echo' | 'confirm'; value?: string }

/** Describes a flow step id (command id or `__kind:value` special step) for display. */
export function describeStep(id: string, commands: Command[]): StepInfo {
    const special = /^__(cmd|sleep|echo|confirm):([\s\S]*)$/.exec(id);
    if (special) {
        const [, kind, value] = special as unknown as [string, 'cmd' | 'sleep' | 'echo' | 'confirm', string];
        switch (kind) {
            case 'cmd': return { icon: 'terminal', label: value.split('\n')[0], detail: 'Custom command', editable: kind, value };
            case 'sleep': return { icon: 'watch', label: `Wait ${Number(value) >= 1000 ? `${Number(value) / 1000}s` : `${value}ms`}`, editable: kind, value };
            case 'echo': return { icon: 'comment', label: value, detail: 'Echo', editable: kind, value };
            case 'confirm': return { icon: 'question', label: value || 'Continue?', detail: 'Confirmation', editable: kind, value };
        }
    }
    const c = commands.find(x => x.id === id);
    return c ? { icon: 'play', label: c.title, detail: c.command } : { icon: 'warning', label: 'Missing command', detail: id, missing: true };
}
