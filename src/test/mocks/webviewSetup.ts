/* Globals the webview code expects; must be imported before any webview module. */
type Listener = (e: unknown) => void;

const listeners = new Map<string, Set<Listener>>();
export const posted: unknown[] = [];
export let webviewState: Record<string, unknown> | undefined;

export const resetWebview = (state?: Record<string, unknown>) => {
    posted.length = 0;
    webviewState = state;
    listeners.clear();
};

export const dispatchMessage = (data: unknown) => (listeners.get('message') || new Set()).forEach(l => l({ data }));
export const listenerCount = (type: string) => listeners.get(type)?.size ?? 0;

const g = globalThis as Record<string, unknown>;
g.IS_REACT_ACT_ENVIRONMENT = true;
g.window = {
    addEventListener: (type: string, l: Listener) => { (listeners.get(type) ?? listeners.set(type, new Set()).get(type)!).add(l); },
    removeEventListener: (type: string, l: Listener) => { listeners.get(type)?.delete(l); }
};
g.acquireVsCodeApi = () => ({
    postMessage: (m: unknown) => { posted.push(m); },
    getState: () => webviewState,
    setState: (s: Record<string, unknown>) => { webviewState = s; }
});
