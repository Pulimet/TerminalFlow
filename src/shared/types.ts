export type Scope = 'workspace' | 'user';
export type Tab = 'commands' | 'flows' | 'history';
export type Env = Record<string, string>;

export interface Command {
    id: string;
    title: string;
    description: string;
    category: string;
    command: string;
    runInNewTerminal?: boolean;
    source?: Scope;
    /** Working directory, absolute or relative to the workspace folder. */
    cwd?: string;
    env?: Env;
    tags?: string[];
    /** Asks for confirmation before running. */
    dangerous?: boolean;
}

export interface Flow {
    id: string;
    title: string;
    description: string;
    category: string;
    sequence: string[];
    runInNewTerminal?: boolean;
    source?: Scope;
    tags?: string[];
    /** Keeps running the remaining steps after a failed step. */
    continueOnError?: boolean;
    /** Number of times a failed step is retried (shell integration only). */
    retries?: number;
}

export type DetectedSource = 'npm' | 'make' | 'just' | 'gradle' | 'compose' | 'task';

/** Read-only command discovered from project files such as package.json or a Makefile. */
export interface DetectedCommand extends Command {
    detected: DetectedSource;
    /** VS Code task label, for entries coming from .vscode/tasks.json. */
    taskLabel?: string;
}

export type Variables = Record<string, string>;

export type RunStatus = 'running' | 'success' | 'failed' | 'unknown' | 'cancelled';
export type RunKind = 'command' | 'flow';

export interface RunRecord {
    /** `cmd:<id>` or `flow:<id>`. */
    key: string;
    kind: RunKind;
    id: string;
    title: string;
    status: RunStatus;
    exitCode?: number;
    startedAt: number;
    durationMs?: number;
    /** Per-step status for flows, indexed like the flow sequence. */
    steps?: (RunStatus | undefined)[];
}

/** Messages sent from the webview to the extension host. */
export type WebviewMessage =
    | { type: 'runCommand'; id: string; variables?: Variables }
    | { type: 'runFlow'; id: string; fromIndex?: number; only?: boolean }
    | { type: 'saveCommand'; data: Command }
    | { type: 'deleteCommand'; id: string }
    | { type: 'saveFlow'; data: Flow }
    | { type: 'deleteFlow'; id: string }
    | { type: 'reorderCommands'; data: Command[] }
    | { type: 'reorderFlows'; data: Flow[] }
    | { type: 'saveCommandCategoryOrder'; data: string[] }
    | { type: 'saveFlowCategoryOrder'; data: string[] }
    | { type: 'renameCommandCategory'; oldName: string; newName: string }
    | { type: 'renameFlowCategory'; oldName: string; newName: string }
    | { type: 'moveCommand'; id: string; targetSource: Scope }
    | { type: 'moveFlow'; id: string; targetSource: Scope }
    | { type: 'copyCommand'; id: string; variables?: Variables }
    | { type: 'copyToClipboard'; text: string }
    | { type: 'saveScope'; scope: Scope }
    | { type: 'saveTab'; tab: Tab }
    | { type: 'refresh' }
    | { type: 'exportCommands'; ids?: string[] }
    | { type: 'importCommands' }
    | { type: 'exportFlows'; ids?: string[] }
    | { type: 'importFlows' }
    | { type: 'setLocked'; locked: boolean }
    | { type: 'togglePin'; key: string }
    | { type: 'cancelRun'; key: string }
    | { type: 'clearHistory' }
    | { type: 'pickVariable'; requestId: string; name: string; kind: 'branch' | 'file' }
    | { type: 'pickFlowStep'; requestId: string }
    | { type: 'exportFlowAs'; id: string }
    | { type: 'saveDetected'; id: string }
    | { type: 'refreshDetected' };

export type WebviewMessageType = WebviewMessage['type'];

/** Messages sent from the extension host to the webview. */
export interface UpdateDataMessage {
    type: 'updateData';
    commands: Command[];
    flows: Flow[];
    commandCategoryOrder: string[];
    flowCategoryOrder: string[];
    scope: Scope;
    tab: Tab;
    detected?: DetectedCommand[];
    pinned?: string[];
}

export interface RunStateMessage {
    type: 'runState';
    /** Active or last run per item key. */
    runs: Record<string, RunRecord>;
    history: RunRecord[];
}

export type HostAction =
    | { action: 'add' }
    | { action: 'toggleLock' }
    | { action: 'import' }
    | { action: 'export' }
    | { action: 'collapseAll' }
    | { action: 'focusSearch' }
    | { action: 'edit'; kind: RunKind; id: string };

export type HostActionMessage = { type: 'hostAction' } & HostAction;

export interface PickResultMessage {
    type: 'pickResult';
    requestId: string;
    /** Chosen value; undefined when the user cancelled. */
    value?: string;
}

export type HostMessage = UpdateDataMessage | RunStateMessage | HostActionMessage | PickResultMessage;
