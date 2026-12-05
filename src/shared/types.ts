export type Scope = 'workspace' | 'user';
export type Tab = 'commands' | 'flows';

export interface Command {
    id: string;
    title: string;
    description: string;
    category: string;
    command: string;
    runInNewTerminal?: boolean;
    source?: Scope;
}

export interface Flow {
    id: string;
    title: string;
    description: string;
    category: string;
    sequence: string[];
    runInNewTerminal?: boolean;
    source?: Scope;
}

export type Variables = Record<string, string>;

/** Messages sent from the webview to the extension host. */
export type WebviewMessage =
    | { type: 'runCommand'; id: string; variables?: Variables }
    | { type: 'runFlow'; id: string; fromIndex?: number }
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
    | { type: 'importFlows' };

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
}
