import React, { forwardRef, useCallback, useImperativeHandle, useMemo, useRef } from 'react';
import type { SendMessage } from '../../hooks/useExtensionData';
import { Command, Scope } from '../../types';
import type { DetectedCommand, RunRecord } from '../../../shared/types';
import { matchesQuery } from '../../../shared/search';
import { useCommandActions } from '../../hooks/useCommandActions';
import { useListLogic } from '../../hooks/useListLogic';
import { usePersistedState } from '../../hooks/usePersistedState';
import { CommandItem } from './CommandItem';
import { CommandForm } from './CommandForm';
import { ItemList, handleRowKeys } from '../ItemList';
import { Section } from '../Section';
import { Toolbar } from '../Toolbar';
import { Button, EmptyState, IconButton } from '../ui';

export interface ListHandle { focusSearch: () => void; collapseAll: () => void; }

interface CommandViewProps {
    commands: Command[];
    detected: DetectedCommand[];
    pinned: string[];
    runs: Record<string, RunRecord>;
    history: RunRecord[];
    scope: Scope;
    categoryOrder: string[];
    view: 'list' | 'form';
    setView: (view: 'list' | 'form') => void;
    editingItem: Command | undefined;
    setEditingItem: (item: Command | undefined) => void;
    sendMessage: SendMessage;
    locked: boolean;
    onUnlock: () => void;
}

const filterCommand = (c: Command, q: string) => matchesQuery({ title: c.title, text: `${c.command} ${c.description} ${c.category}`, tags: c.tags }, q);
export const lastRun = (key: string, runs: Record<string, RunRecord>, history: RunRecord[]) => runs[key] ?? history.find(h => h.key === key);

export const CommandView = forwardRef<ListHandle, CommandViewProps>((props, ref) => {
    const { commands, detected, pinned, runs, history, scope, categoryOrder, view, setView, editingItem, setEditingItem, sendMessage, locked, onUnlock } = props;
    const scoped = useMemo(() => commands.filter(c => (c.source || 'workspace') === scope), [commands, scope]);
    const actions = useCommandActions({ scope, setView, setEditingItem, sendMessage });
    const searchRef = useRef<HTMLInputElement>(null);
    const [pinnedOpen, setPinnedOpen] = usePersistedState('tf-pinned-commands', true);
    const [detectedOpen, setDetectedOpen] = usePersistedState('tf-detected-open', true);

    const logic = useListLogic<Command>({
        items: scoped, categoryOrder, storageKey: 'commands', filterCallback: filterCommand,
        // Other-scope commands are kept so a reorder never drops them.
        onReorderItems: items => sendMessage('reorderCommands', { data: [...items, ...commands.filter(c => (c.source || 'workspace') !== scope)] }),
        onReorderCategories: order => sendMessage('saveCommandCategoryOrder', { data: order })
    });

    const visibleDetected = useMemo(() => scope === 'workspace'
        ? detected.filter(d => !logic.searchQuery.trim() || filterCommand(d, logic.searchQuery)) : [], [detected, scope, logic.searchQuery]);
    const pinnedItems = useMemo(() => [...logic.filteredItems, ...visibleDetected].filter(c => pinned.includes(`cmd:${c.id}`)), [logic.filteredItems, visibleDetected, pinned]);

    useImperativeHandle(ref, () => ({
        focusSearch: () => searchRef.current?.focus(),
        collapseAll: () => { logic.collapseAll(); setDetectedOpen(false); }
    }));

    const edit = useCallback((c: Command) => { setEditingItem(c); setView('form'); }, [setEditingItem, setView]);
    const run = (id: string, variables?: Record<string, string>) => sendMessage('runCommand', { id, variables });
    const keys = {
        onActivate: (id: string) => {
            const row = document.querySelector<HTMLElement>(`[data-row="${CSS.escape(id)}"]`);
            // Run with the row's current variable values by clicking its run button.
            row?.querySelector<HTMLButtonElement>('.tf-icon-btn--run')?.click();
        },
        onEdit: (id: string) => { const c = scoped.find(x => x.id === id); if (c) edit(c); },
        onDelete: (id: string) => { if (scoped.some(x => x.id === id)) actions.handleDelete(id); }
    };

    if (view === 'form' && !locked) {
        const categories = Array.from(new Set(commands.map(c => c.category).filter(Boolean))).sort();
        return <CommandForm command={editingItem} categories={categories} onSave={actions.handleSave} onCancel={() => { setView('list'); setEditingItem(undefined); }} />;
    }

    const renderItem = (c: Command | DetectedCommand, rowProps?: Parameters<typeof CommandItem>[0]['rowProps']) => {
        const key = `cmd:${c.id}`;
        const isDetected = 'detected' in c;
        return (
            <CommandItem key={key} command={c} locked={locked} pinned={pinned.includes(key)} run={lastRun(key, runs, history)}
                rowProps={rowProps ?? { tabIndex: 0, 'data-row': c.id }}
                onRun={run} onCopy={(id, variables) => sendMessage('copyCommand', { id, variables })}
                onStop={() => sendMessage('cancelRun', { key })} onTogglePin={() => sendMessage('togglePin', { key })}
                onTag={t => logic.setSearchQuery(`#${t}`)}
                {...(isDetected ? { onSaveDetected: () => sendMessage('saveDetected', { id: c.id }) } : {
                    onEdit: () => edit(c), onDelete: () => actions.handleDelete(c.id), onDuplicate: () => actions.handleDuplicate(c),
                    onMove: () => actions.handleMove(c.id), onExport: () => actions.handleExport(c.id),
                    moveLabel: scope === 'workspace' ? 'Move to Personal' : 'Move to Workspace'
                })} />
        );
    };

    const empty = scoped.length === 0 && visibleDetected.length === 0 && !logic.searchQuery;
    const noMatches = logic.searchQuery && logic.filteredItems.length === 0 && visibleDetected.length === 0;

    return (
        <div className="tf-view">
            <Toolbar ref={searchRef} query={logic.searchQuery} onQuery={logic.setSearchQuery} placeholder="Search commands, #tags" locked={locked}
                onAdd={() => { setEditingItem(undefined); setView('form'); }} addLabel="New command"
                onExpandAll={() => { logic.expandAll(); setDetectedOpen(true); }} onCollapseAll={() => { logic.collapseAll(); setDetectedOpen(false); }}
                onImport={actions.handleImport} onExport={() => actions.handleExport()} />
            <div className="tf-scroll">
                {empty ? (
                    <EmptyState icon="terminal" title={scope === 'workspace' ? 'No workspace commands yet' : 'No personal commands yet'}
                        actions={locked ? <Button variant="primary" icon="unlock" onClick={onUnlock}>Unlock to add</Button>
                            : <Button variant="primary" icon="add" onClick={() => { setEditingItem(undefined); setView('form'); }}>New command</Button>}>
                        {scope === 'workspace' ? 'Save commands to .terminal/commands.json and share them with your team.' : 'Personal commands are available in every workspace.'}
                    </EmptyState>
                ) : noMatches ? (
                    <EmptyState icon="search" title="No matches" actions={<Button onClick={() => logic.setSearchQuery('')}>Clear search</Button>}>Nothing matches “{logic.searchQuery}”.</EmptyState>
                ) : <>
                    {pinnedItems.length > 0 && (
                        <Section icon="pinned" title="Pinned" count={pinnedItems.length} expanded={pinnedOpen} onToggle={() => setPinnedOpen(!pinnedOpen)}>
                            <div role="list" onKeyDown={e => handleRowKeys(e, keys, true)}>{pinnedItems.map(c => renderItem(c))}</div>
                        </Section>
                    )}
                    <ItemList logic={logic} locked={locked} keys={keys}
                        onRenameCategory={(oldName, newName) => sendMessage('renameCommandCategory', { oldName, newName })}
                        renderRow={(c, rowProps) => renderItem(c, rowProps)} />
                    {visibleDetected.length > 0 && (
                        <Section icon="sparkle" title="Detected in project" count={visibleDetected.length} expanded={detectedOpen} onToggle={() => setDetectedOpen(!detectedOpen)}
                            actions={<IconButton icon="refresh" label="Rescan project" onClick={() => sendMessage('refreshDetected')} />}>
                            <div role="list" onKeyDown={e => handleRowKeys(e, keys, true)}>
                                {Object.entries(groupBy(visibleDetected)).map(([cat, items]) => (
                                    <div key={cat} className="tf-subgroup"><div className="tf-subgroup__title">{cat}</div>{items.map(c => renderItem(c))}</div>
                                ))}
                            </div>
                        </Section>
                    )}
                </>}
            </div>
        </div>
    );
});
CommandView.displayName = 'CommandView';

function groupBy(items: DetectedCommand[]) {
    return items.reduce<Record<string, DetectedCommand[]>>((acc, i) => { (acc[i.category] ||= []).push(i); return acc; }, {});
}
