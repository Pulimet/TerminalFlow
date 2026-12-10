import React, { useEffect, useRef, useState } from 'react';
import { usePersistedState } from './hooks/usePersistedState';
import { useExtensionData } from './hooks/useExtensionData';
import { Command, Flow, Tab } from './types';
import type { HostAction } from '../shared/types';
import { Header } from './components/Layout/Header';
import { CommandView, type ListHandle } from './components/Command/CommandView';
import { FlowView } from './components/Flow/FlowView';
import { HistoryView } from './components/History/HistoryView';
import { Skeleton, TooltipHost } from './components/ui';

/** Root component of the Terminal Flow webview. */
const App = () => {
    const [locked, setLocked] = usePersistedState<boolean>('tf-locked', true);
    const [view, setView] = useState<'list' | 'form'>('list');
    const [editingItem, setEditingItem] = useState<Command | Flow | undefined>(undefined);
    const listRef = useRef<ListHandle>(null);

    const onHostAction = (a: HostAction) => {
        switch (a.action) {
            case 'add':
                if (locked) return;
                if (tab === 'history') changeTab('commands');
                setEditingItem(undefined); setView('form');
                break;
            case 'edit': {
                const item = a.kind === 'flow' ? data.flows.find(f => f.id === a.id) : data.commands.find(c => c.id === a.id);
                if (!item) return;
                applyLock(false);
                changeTab(a.kind === 'flow' ? 'flows' : 'commands');
                if (item.source && item.source !== data.scope) data.setScope(item.source);
                setEditingItem(item); setView('form');
                break;
            }
            case 'toggleLock': applyLock(!locked); break;
            case 'import': if (!locked) data.sendMessage(tab === 'flows' ? 'importFlows' : 'importCommands'); break;
            case 'export': data.sendMessage(tab === 'flows' ? 'exportFlows' : 'exportCommands', {}); break;
            case 'collapseAll': listRef.current?.collapseAll(); break;
            case 'focusSearch':
                if (tab === 'history') changeTab('commands');
                setView('list');
                requestAnimationFrame(() => listRef.current?.focusSearch());
                break;
        }
    };

    const data = useExtensionData(onHostAction);
    const { tab, sendMessage } = data;

    const applyLock = (next: boolean) => {
        setLocked(next);
        if (next) { setView('list'); setEditingItem(undefined); }
    };
    const changeTab = (t: Tab) => { data.setTab(t); setView('list'); setEditingItem(undefined); };

    useEffect(() => { sendMessage('setLocked', { locked }); }, [locked, sendMessage]);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            const el = e.target as HTMLElement;
            if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) && view === 'list' && tab !== 'history') {
                e.preventDefault(); listRef.current?.focusSearch();
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [view, tab]);

    const scoped = <T extends { source?: string }>(items: T[]) => items.filter(i => (i.source || 'workspace') === data.scope).length;
    const runningCount = Object.values(data.runs).filter(r => r.status === 'running').length;
    const common = { pinned: data.pinned, runs: data.runs, history: data.history, scope: data.scope, view, setView, sendMessage, locked, onUnlock: () => applyLock(false) };

    return (
        <div className="tf-app">
            <TooltipHost />
            {view === 'list' && (
                <Header tab={tab} setTab={changeTab} scope={data.scope} setScope={data.setScope} locked={locked} onToggleLock={() => applyLock(!locked)}
                    runningCount={runningCount}
                    counts={{ commands: scoped(data.commands), flows: scoped(data.flows), history: runningCount }} />
            )}
            <main className="tf-content" aria-busy={!data.loaded}>
                {!data.loaded ? <Skeleton /> : tab === 'history' ? (
                    <HistoryView runs={data.runs} history={data.history} sendMessage={sendMessage} />
                ) : tab === 'flows' ? (
                    <FlowView ref={listRef} {...common} flows={data.flows} commands={data.commands} detected={data.detected}
                        categoryOrder={data.flowCategoryOrder} editingItem={editingItem as Flow} setEditingItem={setEditingItem} />
                ) : (
                    <CommandView ref={listRef} {...common} commands={data.commands} detected={data.detected}
                        categoryOrder={data.commandCategoryOrder} editingItem={editingItem as Command} setEditingItem={setEditingItem} />
                )}
            </main>
        </div>
    );
};

export default App;
