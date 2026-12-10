import type { WebviewMessage } from '../shared/types';

interface VsCodeApi {
    postMessage(message: unknown): void;
    getState(): unknown;
    kind?: string;
    setState(state: unknown): void;
}

declare function acquireVsCodeApi(): VsCodeApi;

declare global {
    interface Window { terminalFlowHost?: VsCodeApi; }
}

// acquireVsCodeApi may only be called once per webview. Other hosts (e.g. the IntelliJ plugin's
// embedded browser) provide the same interface as `window.terminalFlowHost`.
export const vscodeApi: VsCodeApi = window.terminalFlowHost ?? acquireVsCodeApi();

export const postMessage = (message: WebviewMessage) => vscodeApi.postMessage(message);

type PersistedState = Record<string, unknown>;

/** Reads a value from the webview state, which survives the view being hidden. */
export function readPersisted<T>(key: string, fallback: T): T {
    const state = (vscodeApi.getState() as PersistedState | undefined) || {};
    return key in state ? (state[key] as T) : fallback;
}

export function writePersisted(key: string, value: unknown) {
    const state = (vscodeApi.getState() as PersistedState | undefined) || {};
    vscodeApi.setState({ ...state, [key]: value });
}

export const isIntelliJ = vscodeApi.kind === 'intellij';
