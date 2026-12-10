import React, { forwardRef, useImperativeHandle, useMemo, useRef } from 'react';
import type { SendMessage } from '../../hooks/useExtensionData';
import { Command, Flow, Scope } from '../../types';
import type { DetectedCommand, RunRecord } from '../../../shared/types';
import { matchesQuery } from '../../../shared/search';
import { useFlowActions } from '../../hooks/useFlowActions';
import { useListLogic } from '../../hooks/useListLogic';
import { usePersistedState } from '../../hooks/usePersistedState';
import { FlowItem } from './FlowItem';
import { FlowForm } from './FlowForm';
import { ItemList, handleRowKeys } from '../ItemList';
import { Section } from '../Section';
import { Toolbar } from '../Toolbar';
import { Button, EmptyState } from '../ui';
import { lastRun, type ListHandle } from '../Command/CommandView';

interface FlowViewProps {
    flows: Flow[];
    commands: Command[];
    detected: DetectedCommand[];
    pinned: string[];
    runs: Record<string, RunRecord>;
    history: RunRecord[];
    scope: Scope;
    categoryOrder: string[];
    view: 'list' | 'form';
    setView: (view: 'list' | 'form') => void;
    editingItem: Flow | undefined;
    setEditingItem: (item: Flow | undefined) => void;
    sendMessage: SendMessage;
    locked: boolean;
    onUnlock: () => void;
}

export const FlowView = forwardRef<ListHandle, FlowViewProps>((props, ref) => {
    const { flows, commands, detected, pinned, runs, history, scope, categoryOrder, view, setView, editingItem, setEditingItem, sendMessage, locked, onUnlock } = props;
    const scoped = useMemo(() => flows.filter(f => (f.source || 'workspace') === scope), [flows, scope]);
    const allCommands = useMemo(() => [...commands, ...detected], [commands, detected]);
    const actions = useFlowActions({ scope, setView, setEditingItem, sendMessage });
    const searchRef = useRef<HTMLInputElement>(null);
    const [pinnedOpen, setPinnedOpen] = usePersistedState('tf-pinned-flows', true);

    const filterFlow = useMemo(() => (f: Flow, q: string) => matchesQuery({
        title: f.title,
        text: `${f.description} ${f.category} ${f.sequence.map(id => allCommands.find(c => c.id === id)?.title ?? id).join(' ')}`,
        tags: f.tags
    }, q), [allCommands]);

    const logic = useListLogic<Flow>({
        items: scoped, categoryOrder, storageKey: 'flows', filterCallback: filterFlow,
        // Other-scope flows are kept so a reorder never drops them.
        onReorderItems: items => sendMessage('reorderFlows', { data: [...items, ...flows.filter(f => (f.source || 'workspace') !== scope)] }),
        onReorderCategories: order => sendMessage('saveFlowCategoryOrder', { data: order })
    });

    useImperativeHandle(ref, () => ({ focusSearch: () => searchRef.current?.focus(), collapseAll: logic.collapseAll }));

    const edit = (f: Flow) => { setEditingItem(f); setView('form'); };
    const keys = {
        onActivate: (id: string) => sendMessage('runFlow', { id }),
        onEdit: (id: string) => { const f = scoped.find(x => x.id === id); if (f) edit(f); },
        onDelete: (id: string) => actions.handleDelete(id)
    };

    if (view === 'form' && !locked) {
        const categories = Array.from(new Set(flows.map(f => f.category).filter(Boolean))).sort();
        return <FlowForm flow={editingItem} commands={allCommands} categories={categories} onSave={actions.handleSave} onCancel={() => { setView('list'); setEditingItem(undefined); }} />;
    }

    const pinnedItems = logic.filteredItems.filter(f => pinned.includes(`flow:${f.id}`));
    const renderItem = (f: Flow, rowProps?: Parameters<typeof FlowItem>[0]['rowProps']) => {
        const key = `flow:${f.id}`;
        return (
            <FlowItem key={key} flow={f} commands={allCommands} locked={locked} pinned={pinned.includes(key)} run={lastRun(key, runs, history)}
                rowProps={rowProps ?? { tabIndex: 0, 'data-row': f.id }}
                onRun={(fromIndex, only) => sendMessage('runFlow', { id: f.id, fromIndex, only })} onCopyStep={text => sendMessage('copyToClipboard', { text })} onStop={() => sendMessage('cancelRun', { key })}
                onTogglePin={() => sendMessage('togglePin', { key })} onTag={t => logic.setSearchQuery(`#${t}`)}
                onExportAs={() => sendMessage('exportFlowAs', { id: f.id })}
                onEdit={() => edit(f)} onDelete={() => actions.handleDelete(f.id)} onDuplicate={() => actions.handleDuplicate(f)}
                onMove={() => actions.handleMove(f.id)} onExport={() => actions.handleExport(f.id)}
                moveLabel={scope === 'workspace' ? 'Move to Personal' : 'Move to Workspace'} />
        );
    };

    return (
        <div className="tf-view">
            <Toolbar ref={searchRef} query={logic.searchQuery} onQuery={logic.setSearchQuery} placeholder="Search flows, #tags" locked={locked}
                onAdd={() => { setEditingItem(undefined); setView('form'); }} addLabel="New flow"
                onExpandAll={logic.expandAll} onCollapseAll={logic.collapseAll}
                onImport={actions.handleImport} onExport={() => actions.handleExport()} />
            <div className="tf-scroll">
                {scoped.length === 0 ? (
                    <EmptyState icon="list-ordered" title="No flows yet"
                        actions={locked ? <Button variant="primary" icon="unlock" onClick={onUnlock}>Unlock to add</Button>
                            : <Button variant="primary" icon="add" onClick={() => { setEditingItem(undefined); setView('form'); }}>New flow</Button>}>
                        Chain commands, waits and confirmations into one-click workflows.
                    </EmptyState>
                ) : logic.filteredItems.length === 0 ? (
                    <EmptyState icon="search" title="No matches" actions={<Button onClick={() => logic.setSearchQuery('')}>Clear search</Button>}>Nothing matches “{logic.searchQuery}”.</EmptyState>
                ) : <>
                    {pinnedItems.length > 0 && (
                        <Section icon="pinned" title="Pinned" count={pinnedItems.length} expanded={pinnedOpen} onToggle={() => setPinnedOpen(!pinnedOpen)}>
                            <div role="list" onKeyDown={e => handleRowKeys(e, keys, true)}>{pinnedItems.map(f => renderItem(f))}</div>
                        </Section>
                    )}
                    <ItemList logic={logic} locked={locked} keys={keys}
                        onRenameCategory={(oldName, newName) => sendMessage('renameFlowCategory', { oldName, newName })}
                        renderRow={(f, rowProps) => renderItem(f, rowProps)} />
                </>}
            </div>
        </div>
    );
});
FlowView.displayName = 'FlowView';
