import * as vscode from 'vscode';
import { exec } from 'child_process';
import { VariableSpec, parseVariables } from '../shared/variables';
import { Variables } from '../shared/types';

/** Lists local git branches of the workspace, newest first. Empty when git is unavailable. */
export function listBranches(cwd: string): Promise<string[]> {
    return new Promise(resolve => {
        exec('git for-each-ref --sort=-committerdate --format=%(refname:short) refs/heads', { cwd, timeout: 5000 }, (err, out) => {
            resolve(err ? [] : out.split('\n').map(s => s.trim()).filter(Boolean));
        });
    });
}

/** Lets the user pick a value for a `branch` or `file` variable. */
export async function pickValue(kind: 'branch' | 'file', name: string, rootPath: string): Promise<string | undefined> {
    if (kind === 'branch') {
        const branches = await listBranches(rootPath);
        if (!branches.length) return vscode.window.showInputBox({ prompt: `Branch for ${name}` });
        return vscode.window.showQuickPick(branches, { placeHolder: `Branch for ${name}` });
    }
    const files = await vscode.workspace.findFiles('**/*', '**/{node_modules,.git,dist,out,build}/**', 2000);
    const items = files.map(f => vscode.workspace.asRelativePath(f, false)).sort();
    return vscode.window.showQuickPick(items, { placeHolder: `File for ${name}` });
}

async function ask(spec: VariableSpec, rootPath: string, previous?: string): Promise<string | undefined> {
    switch (spec.kind) {
        case 'choice': return spec.options?.length
            ? vscode.window.showQuickPick(spec.options, { placeHolder: `Value for ${spec.name}` })
            : vscode.window.showInputBox({ prompt: `Value for ${spec.name}`, value: previous });
        case 'branch': case 'file': return pickValue(spec.kind, spec.name, rootPath);
        default: return vscode.window.showInputBox({ prompt: `Value for ${spec.name}`, value: previous ?? spec.defaultValue });
    }
}

/** Prompts for every variable in the command. Returns undefined when the user cancels. */
export async function promptVariables(command: string, rootPath: string, previous?: Variables): Promise<Variables | undefined> {
    const values: Variables = {};
    for (const spec of parseVariables(command)) {
        const value = await ask(spec, rootPath, previous?.[spec.name]);
        if (value === undefined) return undefined;
        values[spec.name] = value;
    }
    return values;
}
