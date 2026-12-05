import type { WebviewMessage } from '../shared/types';

interface VsCodeApi {
    postMessage(message: unknown): void;
    getState(): unknown;
    setState(state: unknown): void;
}

declare function acquireVsCodeApi(): VsCodeApi;

// acquireVsCodeApi may only be called once per webview.
export const vscodeApi: VsCodeApi = acquireVsCodeApi();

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
