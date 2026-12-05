import { Command, Flow, Scope, Tab, WebviewMessage, Variables } from './types';

const MAX_ID = 200;
const MAX_TEXT = 2000;
const MAX_COMMAND = 20000;
const MAX_STEPS = 500;
const MAX_ITEMS = 5000;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown, max = MAX_TEXT): v is string => typeof v === 'string' && v.length <= max;
const isScope = (v: unknown): v is Scope => v === 'workspace' || v === 'user';
const isTab = (v: unknown): v is Tab => v === 'commands' || v === 'flows';
const isStrArray = (v: unknown, max = MAX_ITEMS): v is string[] => Array.isArray(v) && v.length <= max && v.every(s => isStr(s, MAX_COMMAND));

function baseFields(v: Record<string, unknown>) {
    if (!isStr(v.id, MAX_ID) || !v.id || !isStr(v.title)) return null;
    const description = v.description === undefined ? '' : v.description;
    const category = v.category === undefined ? '' : v.category;
    if (!isStr(description) || !isStr(category)) return null;
    if (v.runInNewTerminal !== undefined && typeof v.runInNewTerminal !== 'boolean') return null;
    if (v.source !== undefined && !isScope(v.source)) return null;
    return {
        id: v.id, title: v.title, description, category,
        ...(v.runInNewTerminal !== undefined ? { runInNewTerminal: v.runInNewTerminal } : {}),
        ...(v.source !== undefined ? { source: v.source } : {})
    };
}

/** Returns a sanitized Command containing only known fields, or null if invalid. */
export function toCommand(v: unknown): Command | null {
    if (!isObj(v)) return null;
    const base = baseFields(v);
    if (!base || !isStr(v.command, MAX_COMMAND)) return null;
    return { ...base, command: v.command } as Command;
}

/** Returns a sanitized Flow containing only known fields, or null if invalid. */
export function toFlow(v: unknown): Flow | null {
    if (!isObj(v)) return null;
    const base = baseFields(v);
    if (!base || !isStrArray(v.sequence, MAX_STEPS)) return null;
    return { ...base, sequence: v.sequence } as Flow;
}

function toList<T>(v: unknown, conv: (x: unknown) => T | null): T[] | null {
    if (!Array.isArray(v) || v.length > MAX_ITEMS) return null;
    const out: T[] = [];
    for (const x of v) { const c = conv(x); if (!c) return null; out.push(c); }
    return out;
}
export const toCommands = (v: unknown) => toList(v, toCommand);
export const toFlows = (v: unknown) => toList(v, toFlow);

const VAR_NAME = /^\w{1,100}$/;
function toVariables(v: unknown): Variables | undefined | null {
    if (v === undefined) return undefined;
    if (!isObj(v)) return null;
    const out: Variables = {};
    for (const [k, val] of Object.entries(v)) {
        if (!VAR_NAME.test(k) || !isStr(val, 4000)) return null;
        out[k] = val;
    }
    return out;
}

/** Validates an untrusted message coming from the webview. Returns undefined if malformed. */
export function parseWebviewMessage(raw: unknown): WebviewMessage | undefined {
    if (!isObj(raw) || typeof raw.type !== 'string') return undefined;
    const r = raw;
    switch (r.type) {
        case 'runCommand': case 'copyCommand': {
            const variables = toVariables(r.variables);
            if (!isStr(r.id, MAX_ID) || variables === null) return undefined;
            return { type: r.type, id: r.id, variables };
        }
        case 'runFlow':
            if (!isStr(r.id, MAX_ID)) return undefined;
            if (r.fromIndex !== undefined && !(Number.isInteger(r.fromIndex) && (r.fromIndex as number) >= 0)) return undefined;
            return { type: 'runFlow', id: r.id, fromIndex: r.fromIndex as number | undefined };
        case 'saveCommand': { const data = toCommand(r.data); return data ? { type: 'saveCommand', data } : undefined; }
        case 'saveFlow': { const data = toFlow(r.data); return data ? { type: 'saveFlow', data } : undefined; }
        case 'deleteCommand': case 'deleteFlow':
            return isStr(r.id, MAX_ID) ? { type: r.type, id: r.id } : undefined;
        case 'reorderCommands': { const data = toCommands(r.data); return data ? { type: 'reorderCommands', data } : undefined; }
        case 'reorderFlows': { const data = toFlows(r.data); return data ? { type: 'reorderFlows', data } : undefined; }
        case 'saveCommandCategoryOrder': case 'saveFlowCategoryOrder':
            return isStrArray(r.data) ? { type: r.type, data: r.data } : undefined;
        case 'renameCommandCategory': case 'renameFlowCategory':
            return isStr(r.oldName) && isStr(r.newName) ? { type: r.type, oldName: r.oldName, newName: r.newName } : undefined;
        case 'moveCommand': case 'moveFlow':
            return isStr(r.id, MAX_ID) && isScope(r.targetSource) ? { type: r.type, id: r.id, targetSource: r.targetSource } : undefined;
        case 'copyToClipboard': return isStr(r.text, 100000) ? { type: 'copyToClipboard', text: r.text } : undefined;
        case 'saveScope': return isScope(r.scope) ? { type: 'saveScope', scope: r.scope } : undefined;
        case 'saveTab': return isTab(r.tab) ? { type: 'saveTab', tab: r.tab } : undefined;
        case 'exportCommands': case 'exportFlows':
            if (r.ids !== undefined && !isStrArray(r.ids)) return undefined;
            return { type: r.type, ids: r.ids as string[] | undefined };
        case 'importCommands': case 'importFlows': case 'refresh':
            return { type: r.type };
        default: return undefined;
    }
}

/** Parses the content of an imported commands file (array or `{commands}`). */
export function parseCommandsImport(json: unknown): Command[] | null {
    return toCommands(Array.isArray(json) ? json : isObj(json) ? json.commands : undefined);
}

/** Parses the content of an imported flows file (`{flows, commands?}`). */
export function parseFlowsImport(json: unknown): { flows: Flow[]; commands: Command[] } | null {
    if (!isObj(json)) return null;
    const flows = json.flows === undefined ? [] : toFlows(json.flows);
    const commands = json.commands === undefined ? [] : toCommands(json.commands);
    return flows && commands ? { flows, commands } : null;
}
