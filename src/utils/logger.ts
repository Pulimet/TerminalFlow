import * as vscode from 'vscode';

let channel: vscode.OutputChannel | undefined;
const getChannel = () => channel ?? (channel = vscode.window.createOutputChannel('Terminal Flow'));

export const log = {
    info: (msg: string) => getChannel().appendLine(`[info] ${msg}`),
    error: (msg: string, notify = false) => {
        getChannel().appendLine(`[error] ${msg}`);
        if (notify) vscode.window.showErrorMessage(`Terminal Flow: ${msg}`);
    },
    dispose: () => { channel?.dispose(); channel = undefined; }
};
