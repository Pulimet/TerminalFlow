/* Minimal in-memory stand-in for the `vscode` module, used only by unit tests (esbuild alias). */

export interface Disposable { dispose(): void; }

export class EventEmitter<T> {
    private listeners = new Set<(e: T) => void>();
    public event = (cb: (e: T) => void): Disposable => {
        this.listeners.add(cb);
        return { dispose: () => { this.listeners.delete(cb); } };
    };
    public fire(e: T) { [...this.listeners].forEach(l => l(e)); }
    public dispose() { this.listeners.clear(); }
}

export class RelativePattern { constructor(public base: string, public pattern: string) { } }

export const Uri = {
    joinPath: (base: { path: string }, ...parts: string[]) => ({ path: [base.path, ...parts].join('/'), toString() { return this.path; } }),
    file: (p: string) => ({ path: p, fsPath: p })
};

export interface FakeWatcher {
    fire: { change: () => void; create: () => void; delete: () => void };
    onDidChange: (cb: () => void) => Disposable;
    onDidCreate: (cb: () => void) => Disposable;
    onDidDelete: (cb: () => void) => Disposable;
    dispose: () => void;
    disposed: boolean;
}

export class FakeTerminal {
    public sent: string[] = [];
    public shown = false;
    public disposed = false;
    public exitStatus: unknown = undefined;
    public shellIntegration: { executeCommand: (c: string) => object } | undefined;
    constructor(public name: string) { }
    show() { this.shown = true; }
    sendText(t: string) { this.sent.push(t); }
    dispose() { this.disposed = true; }
}

const channel = { lines: [] as string[], appendLine(l: string) { this.lines.push(l); }, dispose() { channel.disposed = true; }, disposed: false };

/** Mutable state that tests can inspect and reset. */
export const mock = {
    errors: [] as string[],
    warnings: [] as string[],
    infos: [] as string[],
    statusBar: [] as string[],
    warningChoice: undefined as string | undefined,
    warningOptions: undefined as { detail?: string } | undefined,
    quickPickResult: undefined as unknown,
    quickPickItems: [] as unknown[],
    openDialogResult: undefined as unknown,
    saveDialogResult: undefined as unknown,
    clipboard: '',
    executed: [] as { command: string; args: unknown[] }[],
    executeResults: {} as Record<string, unknown>,
    written: [] as { uri: unknown; data: Uint8Array }[],
    fileContents: new Map<unknown, Uint8Array>(),
    config: {} as Record<string, unknown>,
    terminals: [] as FakeTerminal[],
    watchers: [] as FakeWatcher[],
    channel,
    reset() {
        this.errors = []; this.warnings = []; this.infos = []; this.statusBar = [];
        this.warningChoice = undefined; this.warningOptions = undefined; this.quickPickResult = undefined; this.quickPickItems = [];
        this.openDialogResult = undefined; this.saveDialogResult = undefined; this.clipboard = '';
        this.executed = []; this.executeResults = {}; this.written = []; this.fileContents = new Map();
        this.config = {}; this.terminals = []; this.watchers = [];
        channel.lines = []; channel.disposed = false;
        workspace.isTrusted = true;
        env.shell = '/bin/zsh';
        delete window.onDidEndTerminalShellExecution;
        delete window.onDidChangeTerminalShellIntegration;
    }
};

const closeEmitter = new EventEmitter<FakeTerminal>();
export const fireTerminalClosed = (t: FakeTerminal) => closeEmitter.fire(t);

export const window: Record<string, any> = {
    showErrorMessage: (m: string) => { mock.errors.push(m); return Promise.resolve(undefined); },
    showWarningMessage: (m: string, opts?: { detail?: string }) => { mock.warnings.push(m); mock.warningOptions = opts; return Promise.resolve(mock.warningChoice); },
    showInformationMessage: (m: string) => { mock.infos.push(m); return Promise.resolve(undefined); },
    setStatusBarMessage: (m: string) => { mock.statusBar.push(m); return { dispose() { } }; },
    showQuickPick: (items: unknown[]) => { mock.quickPickItems = items; return Promise.resolve(mock.quickPickResult); },
    showOpenDialog: () => Promise.resolve(mock.openDialogResult),
    showSaveDialog: () => Promise.resolve(mock.saveDialogResult),
    createOutputChannel: () => channel,
    createTerminal: (name: string) => { const t = new FakeTerminal(name); mock.terminals.push(t); return t; },
    onDidCloseTerminal: closeEmitter.event,
    registerWebviewViewProvider: () => ({ dispose() { } }),
    createStatusBarItem: () => ({ text: '', tooltip: '', command: undefined, backgroundColor: undefined, show() { }, hide() { }, dispose() { } }),
    terminals: [] as FakeTerminal[],
    activeTerminal: undefined
};

export const StatusBarAlignment = { Left: 1, Right: 2 };
export const QuickPickItemKind = { Separator: -1, Default: 0 };
export class ThemeColor { constructor(public id: string) { } }
export class ThemeIcon { constructor(public id: string) { } }
export const tasks = {
    fetchTasks: () => Promise.resolve([]),
    executeTask: () => Promise.resolve({}),
    onDidEndTaskProcess: new EventEmitter<unknown>().event
};

export const env = {
    shell: '/bin/zsh',
    clipboard: { writeText: (t: string) => { mock.clipboard = t; return Promise.resolve(); } }
};

export const workspace = {
    isTrusted: true,
    workspaceFolders: undefined as undefined | { uri: { fsPath: string } }[],
    onDidChangeConfiguration: new EventEmitter<{ affectsConfiguration(s: string): boolean }>().event,
    findFiles: () => Promise.resolve([]),
    getConfiguration: () => ({
        get: <T>(key: string, def: T): T => (key in mock.config ? mock.config[key] as T : def)
    }),
    createFileSystemWatcher: (): FakeWatcher => {
        const ch = new EventEmitter<void>(), cr = new EventEmitter<void>(), de = new EventEmitter<void>();
        const w: FakeWatcher = {
            fire: { change: () => ch.fire(undefined), create: () => cr.fire(undefined), delete: () => de.fire(undefined) },
            onDidChange: ch.event, onDidCreate: cr.event, onDidDelete: de.event,
            dispose: () => { w.disposed = true; }, disposed: false
        };
        mock.watchers.push(w);
        return w;
    },
    fs: {
        readFile: (uri: unknown) => {
            const d = mock.fileContents.get(uri);
            return d ? Promise.resolve(d) : Promise.reject(new Error('not found'));
        },
        writeFile: (uri: unknown, data: Uint8Array) => { mock.written.push({ uri, data }); return Promise.resolve(); }
    }
};

export const commands = {
    executeCommand: (command: string, ...args: unknown[]) => {
        mock.executed.push({ command, args });
        return Promise.resolve(mock.executeResults[command]);
    },
    registered: new Map<string, (...a: unknown[]) => unknown>(),
    registerCommand: (id: string, cb: (...a: unknown[]) => unknown) => {
        commands.registered.set(id, cb);
        return { dispose() { } };
    }
};
