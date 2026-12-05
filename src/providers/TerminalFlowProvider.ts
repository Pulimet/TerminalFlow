import * as vscode from 'vscode';
import { randomBytes } from 'crypto';
import { DataManager } from '../services/DataManager';
import { TrustService } from '../services/TrustService';
import { ViewState } from './ViewState';
import { createHandlers, handleWebviewMessage } from './messageHandler';
import { UpdateDataMessage } from '../shared/types';

export class TerminalFlowProvider implements vscode.WebviewViewProvider, vscode.Disposable {
    public static readonly viewType = 'terminal-flow-view';
    private _view?: vscode.WebviewView;
    private state: ViewState;
    private disposables: vscode.Disposable[] = [];
    private viewDisposables: vscode.Disposable[] = [];

    constructor(
        private readonly _context: vscode.ExtensionContext,
        private readonly _dataManager: DataManager,
        private readonly _trust: TrustService
    ) {
        this.state = new ViewState(_context.workspaceState);
        this.disposables.push(this._dataManager.onDidChangeData(() => this.refreshData()));
    }

    public resolveWebviewView(webviewView: vscode.WebviewView) {
        this.viewDisposables.forEach(d => d.dispose());
        this._view = webviewView;
        const distUri = vscode.Uri.joinPath(this._context.extensionUri, 'dist');
        webviewView.webview.options = { enableScripts: true, localResourceRoots: [distUri] };
        webviewView.webview.html = this._getHtmlForWebview(webviewView.webview, distUri);

        const handlers = createHandlers({ dataManager: this._dataManager, trust: this._trust, state: this.state, refresh: () => this.refreshData() });
        this.viewDisposables = [
            webviewView.webview.onDidReceiveMessage(data => handleWebviewMessage(data, handlers)),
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
        const message: UpdateDataMessage = { type: 'updateData', commands, flows, commandCategoryOrder, flowCategoryOrder, scope, tab };
        view.webview.postMessage(message);
    }

    private _getHtmlForWebview(webview: vscode.Webview, distUri: vscode.Uri) {
        const scriptUri = webview.asWebviewUri(vscode.Uri.joinPath(distUri, 'webview.js'));
        const styleMainUri = webview.asWebviewUri(vscode.Uri.joinPath(distUri, 'webview.css'));
        const nonce = randomBytes(16).toString('base64');
        const csp = [
            `default-src 'none'`,
            `style-src ${webview.cspSource}`,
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
