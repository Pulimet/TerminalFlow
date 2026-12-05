import { useCallback, useEffect, useRef, useState } from 'react';
import { Command, Flow, Scope, Tab } from '../types';
import type { DetectedCommand, HostAction, HostMessage, RunRecord, WebviewMessage } from '../../shared/types';
import { postMessage } from '../vscodeApi';

/** Sends a message to the extension host; the payload is everything except `type`. */
export type SendMessage = <T extends WebviewMessage['type']>(
    type: T, payload?: Omit<Extract<WebviewMessage, { type: T }>, 'type'>
) => void;

let nextRequest = 0;
const pending = new Map<string, (value: string | undefined) => void>();

/**
 * Custom hook for interacting with the VS Code extension data.
 * @param onHostAction Called for toolbar actions coming from the native view title bar.
 */
export const useExtensionData = (onHostAction?: (action: HostAction) => void) => {
    const [commands, setCommands] = useState<Command[]>([]);
    const [flows, setFlows] = useState<Flow[]>([]);
    const [commandCategoryOrder, setCommandCategoryOrder] = useState<string[]>([]);
    const [flowCategoryOrder, setFlowCategoryOrder] = useState<string[]>([]);
    const [scope, setScopeState] = useState<Scope>('workspace');
    const [tab, setTabState] = useState<Tab>('commands');
    const [detected, setDetected] = useState<DetectedCommand[]>([]);
    const [pinned, setPinned] = useState<string[]>([]);
    const [runs, setRuns] = useState<Record<string, RunRecord>>({});
    const [history, setHistory] = useState<RunRecord[]>([]);
    const [loaded, setLoaded] = useState(false);
    const actionRef = useRef(onHostAction);
    actionRef.current = onHostAction;

    useEffect(() => {
        const handleMessage = (event: MessageEvent) => {
            const message = event.data as HostMessage;
            switch (message?.type) {
                case 'updateData':
                    setCommands(message.commands);
                    setFlows(message.flows);
                    setCommandCategoryOrder(message.commandCategoryOrder || []);
                    setFlowCategoryOrder(message.flowCategoryOrder || []);
                    if (message.scope) setScopeState(message.scope);
                    if (message.tab) setTabState(message.tab);
                    if (message.detected) setDetected(message.detected);
                    if (message.pinned) setPinned(message.pinned);
                    setLoaded(true);
                    break;
                case 'runState':
                    setRuns(message.runs);
                    setHistory(message.history);
                    break;
                case 'pickResult':
                    pending.get(message.requestId)?.(message.value);
                    pending.delete(message.requestId);
                    break;
                case 'hostAction': {
                    const { type: _type, ...action } = message;
                    actionRef.current?.(action as HostAction);
                    break;
                }
            }
        };

        window.addEventListener('message', handleMessage);
        postMessage({ type: 'refresh' });
        return () => window.removeEventListener('message', handleMessage);
    }, []);

    const sendMessage: SendMessage = useCallback((type, payload) => {
        postMessage({ type, ...(payload || {}) } as WebviewMessage);
    }, []);

    const setScope = (newScope: Scope) => { setScopeState(newScope); sendMessage('saveScope', { scope: newScope }); };
    const setTab = (newTab: Tab) => { setTabState(newTab); sendMessage('saveTab', { tab: newTab }); };

    return {
        commands, flows, commandCategoryOrder, flowCategoryOrder, scope, setScope, tab, setTab, sendMessage, loaded,
        detected, pinned, runs, history
    };
};

/** Asks the host for a value (QuickPick) and resolves with the choice, or undefined if cancelled. */
export function requestPick(message: { type: 'pickVariable'; name: string; kind: 'branch' | 'file' } | { type: 'pickFlowStep' }): Promise<string | undefined> {
    const requestId = `r${++nextRequest}`;
    return new Promise(resolve => {
        pending.set(requestId, resolve);
        postMessage({ ...message, requestId } as WebviewMessage);
    });
}
