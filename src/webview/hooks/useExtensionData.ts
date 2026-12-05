import { useCallback, useEffect, useState } from 'react';
import { Command, Flow, Scope, Tab } from '../types';
import type { UpdateDataMessage, WebviewMessage } from '../../shared/types';
import { postMessage } from '../vscodeApi';

/** Sends a message to the extension host; the payload is everything except `type`. */
export type SendMessage = <T extends WebviewMessage['type']>(
    type: T, payload?: Omit<Extract<WebviewMessage, { type: T }>, 'type'>
) => void;

/**
 * Custom hook for interacting with the VS Code extension data.
 */
export const useExtensionData = () => {
    const [commands, setCommands] = useState<Command[]>([]);
    const [flows, setFlows] = useState<Flow[]>([]);
    const [commandCategoryOrder, setCommandCategoryOrder] = useState<string[]>([]);
    const [flowCategoryOrder, setFlowCategoryOrder] = useState<string[]>([]);
    const [scope, setScopeState] = useState<Scope>('workspace');
    const [tab, setTabState] = useState<Tab>('commands');
    const [loaded, setLoaded] = useState(false);

    useEffect(() => {
        const handleMessage = (event: MessageEvent) => {
            const message = event.data as UpdateDataMessage;
            if (message?.type !== 'updateData') return;
            setCommands(message.commands);
            setFlows(message.flows);
            setCommandCategoryOrder(message.commandCategoryOrder || []);
            setFlowCategoryOrder(message.flowCategoryOrder || []);
            if (message.scope) setScopeState(message.scope);
            if (message.tab) setTabState(message.tab);
            setLoaded(true);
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

    return { commands, flows, commandCategoryOrder, flowCategoryOrder, scope, setScope, tab, setTab, sendMessage, loaded };
};
