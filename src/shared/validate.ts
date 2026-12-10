import { Command, Env, Flow, Scope, Tab, WebviewMessage, Variables } from './types';

const MAX_ID = 200;
const MAX_TEXT = 2000;
const MAX_COMMAND = 20000;
const MAX_STEPS = 500;
const MAX_ITEMS = 5000;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown, max = MAX_TEXT): v is string => typeof v === 'string' && v.length <= max;
const isScope = (v: unknown): v is Scope => v === 'workspace' || v === 'user';
const isTab = (v: unknown): v is Tab => v === 'commands' || v === 'flows' || v === 'history';
const MAX_TAGS = 20;
const ENV_NAME = /^[A-Za-z_][A-Za-z0-9_]{0,99}$/;
const isStrArray = (v: unknown, max = MAX_ITEMS): v is string[] => Array.isArray(v) && v.length <= max && v.every(s => isStr(s, MAX_COMMAND));

function baseFields(v: Record<string, unknown>) {
    if (!isStr(v.id, MAX_ID) || !v.id || !isStr(v.title)) return null;
    const description = v.description === undefined ? '' : v.description;
    const category = v.category === undefined ? '' : v.category;
    if (!isStr(description) || !isStr(category)) return null;
    if (v.runInNewTerminal !== undefined && typeof v.runInNewTerminal !== 'boolean') return null;
    if (v.source !== undefined && !isScope(v.source)) return null;
    if (v.tags !== undefined && !(isStrArray(v.tags, MAX_TAGS) && v.tags.every(t => isStr(t, 50)))) return null;
    return {
        id: v.id, title: v.title, description, category,
        ...(v.runInNewTerminal !== undefined ? { runInNewTerminal: v.runInNewTerminal } : {}),
        ...(v.source !== undefined ? { source: v.source } : {}),
        ...(v.tags !== undefined && (v.tags as string[]).length ? { tags: v.tags as string[] } : {})
    };
}

function toEnv(v: unknown): Env | undefined | null {
    if (v === undefined) return undefined;
    if (!isObj(v) || Object.keys(v).length > 100) return null;
    const out: Env = {};
    for (const [k, val] of Object.entries(v)) {
        if (!ENV_NAME.test(k) || !isStr(val, 4000)) return null;
        out[k] = val;
    }
    return out;
}

/** Returns a sanitized Command containing only known fields, or null if invalid. */
export function toCommand(v: unknown): Command | null {
    if (!isObj(v)) return null;
    const base = baseFields(v);
    if (!base || !isStr(v.command, MAX_COMMAND)) return null;
    const env = toEnv(v.env);
    if (env === null || (v.cwd !== undefined && !isStr(v.cwd, 1000)) || (v.dangerous !== undefined && typeof v.dangerous !== 'boolean')) return null;
    return {
        ...base, command: v.command,
        ...(v.cwd ? { cwd: v.cwd } : {}),
        ...(env && Object.keys(env).length ? { env } : {}),
        ...(v.dangerous ? { dangerous: true } : {})
    } as Command;
}

/** Returns a sanitized Flow containing only known fields, or null if invalid. */
export function toFlow(v: unknown): Flow | null {
    if (!isObj(v)) return null;
    const base = baseFields(v);
    if (!base || !isStrArray(v.sequence, MAX_STEPS)) return null;
    if (v.continueOnError !== undefined && typeof v.continueOnError !== 'boolean') return null;
    if (v.retries !== undefined && !(Number.isInteger(v.retries) && (v.retries as number) >= 0 && (v.retries as number) <= 5)) return null;
    return {
        ...base, sequence: v.sequence,
        ...(v.continueOnError ? { continueOnError: true } : {}),
        ...(v.retries ? { retries: v.retries as number } : {})
    } as Flow;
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
            return { type: 'runFlow', id: r.id, fromIndex: r.fromIndex as number | undefined, ...(r.only === true ? { only: true } : {}) };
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
        case 'importCommands': case 'importFlows': case 'refresh': case 'clearHistory': case 'refreshDetected':
            return { type: r.type };
        case 'setLocked': return typeof r.locked === 'boolean' ? { type: 'setLocked', locked: r.locked } : undefined;
        case 'togglePin': case 'cancelRun':
            return isStr(r.key, MAX_ID + 10) ? { type: r.type, key: r.key } : undefined;
        case 'exportFlowAs': case 'saveDetected':
            return isStr(r.id, MAX_ID) ? { type: r.type, id: r.id } : undefined;
        case 'pickVariable':
            if (!isStr(r.requestId, MAX_ID) || !isStr(r.name, 100) || (r.kind !== 'branch' && r.kind !== 'file')) return undefined;
            return { type: 'pickVariable', requestId: r.requestId, name: r.name, kind: r.kind };
        case 'pickFlowStep':
            return isStr(r.requestId, MAX_ID) ? { type: 'pickFlowStep', requestId: r.requestId } : undefined;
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
