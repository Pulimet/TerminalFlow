import * as vscode from 'vscode';
import { randomBytes } from 'crypto';
import { DataManager } from '../services/DataManager';
import { TrustService } from '../services/TrustService';
import { ViewState } from './ViewState';
import { createHandlers, handleWebviewMessage } from './messageHandler';
import { RunTracker } from '../services/RunTracker';
import { DetectionService } from '../services/DetectionService';
import { HostAction, HostMessage, RunStateMessage, UpdateDataMessage, WebviewMessage } from '../shared/types';

export interface ProviderServices { tracker?: RunTracker; detection?: DetectionService; rootPath?: string; }

export class TerminalFlowProvider implements vscode.WebviewViewProvider, vscode.Disposable {
    public static readonly viewType = 'terminal-flow-view';
    private _view?: vscode.WebviewView;
    private state: ViewState;
    private disposables: vscode.Disposable[] = [];
    private viewDisposables: vscode.Disposable[] = [];
    private handlers: ReturnType<typeof createHandlers>;
    private pendingActions: HostAction[] = [];

    constructor(
        private readonly _context: vscode.ExtensionContext,
        private readonly _dataManager: DataManager,
        private readonly _trust: TrustService,
        private readonly services: ProviderServices = {}
    ) {
        this.state = new ViewState(_context.workspaceState);
        this.handlers = createHandlers({
            dataManager: _dataManager, trust: _trust, state: this.state, refresh: () => this.refreshData(),
            tracker: services.tracker, detection: services.detection, rootPath: services.rootPath, post: m => this.post(m)
        });
        this.disposables.push(this._dataManager.onDidChangeData(() => this.refreshData()));
        if (services.detection) this.disposables.push(services.detection.onDidChange(() => this.refreshData()));
        if (services.tracker) this.disposables.push(services.tracker.onDidChange(() => this.postRunState()));
    }

    public get isResolved() { return !!this._view; }

    private post(message: HostMessage) { void this._view?.webview.postMessage(message); }

    /** Runs a webview message handler from the host side (e.g. context menu commands). */
    public dispatch(message: WebviewMessage) { return handleWebviewMessage(message, this.handlers); }

    /** Sends a toolbar action to the webview, revealing the view first if needed. */
    public async postHostAction(action: HostAction) {
        if (!this._view) {
            this.pendingActions.push(action);
            await vscode.commands.executeCommand(`${TerminalFlowProvider.viewType}.focus`);
            return;
        }
        this._view.show?.(true);
        this.post({ type: 'hostAction', ...action });
    }

    private postRunState() {
        const tracker = this.services.tracker;
        if (!tracker || !this._view) return;
        const message: RunStateMessage = { type: 'runState', runs: tracker.runs, history: tracker.history };
        this.post(message);
    }

    public resolveWebviewView(webviewView: vscode.WebviewView) {
        this.viewDisposables.forEach(d => d.dispose());
        this._view = webviewView;
        const distUri = vscode.Uri.joinPath(this._context.extensionUri, 'dist');
        webviewView.webview.options = { enableScripts: true, localResourceRoots: [distUri] };
        webviewView.webview.html = this._getHtmlForWebview(webviewView.webview, distUri);

        this.viewDisposables = [
            webviewView.webview.onDidReceiveMessage(data => {
                void handleWebviewMessage(data, this.handlers);
                // The webview asks for data once mounted; flush actions requested before it existed.
                if ((data as { type?: string })?.type === 'refresh' && this.pendingActions.length) {
                    this.pendingActions.splice(0).forEach(a => this.post({ type: 'hostAction', ...a }));
                }
            }),
            webviewView.onDidChangeVisibility(() => { if (webviewView.visible) this.refreshData(); }),
            webviewView.onDidDispose(() => { if (this._view === webviewView) this._view = undefined; })
        ];
        this.refreshData();
    }

    private async refreshData() {
        const view = this._view;
        if (!view || !view.visible) return;
        const { commandService, flowService } = this._dataManager;
        const { scope, tab } = this.state;
        const [commands, flows, commandCategoryOrder, flowCategoryOrder] = await Promise.all([
            commandService.getCommands(), flowService.getFlows(),
            commandService.getCategoryOrder(scope), flowService.getCategoryOrder(scope)
        ]);
        const message: UpdateDataMessage = {
            type: 'updateData', commands, flows, commandCategoryOrder, flowCategoryOrder, scope, tab,
            detected: this.services.detection?.commands ?? [], pinned: this.state.pinned
        };
        view.webview.postMessage(message);
        this.postRunState();
    }

    private _getHtmlForWebview(webview: vscode.Webview, distUri: vscode.Uri) {
        const scriptUri = webview.asWebviewUri(vscode.Uri.joinPath(distUri, 'webview.js'));
        const styleMainUri = webview.asWebviewUri(vscode.Uri.joinPath(distUri, 'webview.css'));
        const nonce = randomBytes(16).toString('base64');
        const csp = [
            `default-src 'none'`,
            `style-src ${webview.cspSource}`,
            `font-src ${webview.cspSource}`,
            `script-src 'nonce-${nonce}'`
        ].join('; ');

        return `<!DOCTYPE html>
            <html lang="en">
            <head>
                <meta charset="UTF-8">
                <meta name="viewport" content="width=device-width, initial-scale=1.0">
                <meta http-equiv="Content-Security-Policy" content="${csp}">
                <link href="${styleMainUri}" rel="stylesheet">
                <title>Terminal Flow</title>
            </head>
            <body><div id="root"></div><script nonce="${nonce}" src="${scriptUri}"></script></body></html>`;
    }

    public dispose() {
        this.viewDisposables.forEach(d => d.dispose());
        this.disposables.forEach(d => d.dispose());
    }
}
