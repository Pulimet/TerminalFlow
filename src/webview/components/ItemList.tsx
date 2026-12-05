import React, { useState } from 'react';
import { CategoryHeader } from './CategoryHeader';
import { useListLogic } from '../hooks/useListLogic';

type Logic<T extends { id: string; category?: string }> = ReturnType<typeof useListLogic<T>>;

export interface RowProps {
    tabIndex: number;
    'data-row': string;
    draggable: boolean;
    className: string;
    onDragStart: React.DragEventHandler;
    onDragEnd: React.DragEventHandler;
    onDragOver: React.DragEventHandler;
    onDragLeave: React.DragEventHandler;
    onDrop: React.DragEventHandler;
}

export interface RowKeys {
    onActivate: (id: string) => void;
    onEdit?: (id: string) => void;
    onDelete?: (id: string) => void;
}

/** Keyboard navigation between rows: arrows move focus, Enter runs, F2 edits, Delete deletes, Alt+arrows reorder. */
export function handleRowKeys(e: React.KeyboardEvent, keys: RowKeys, locked: boolean, logic?: { moveItemUp: (id: string) => void; moveItemDown: (id: string) => void }) {
    const row = (e.target as HTMLElement).closest<HTMLElement>('[data-row]');
    if (!row || e.target !== row) return;
    const id = row.dataset.row!;
    const rows = Array.from(document.querySelectorAll<HTMLElement>('[data-row]'));
    const i = rows.indexOf(row);
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && e.altKey) {
        if (locked || !logic) return;
        e.preventDefault();
        (e.key === 'ArrowUp' ? logic.moveItemUp : logic.moveItemDown)(id);
        requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-row="${CSS.escape(id)}"]`)?.focus());
    } else if (e.key === 'ArrowDown') { e.preventDefault(); rows[i + 1]?.focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); rows[i - 1]?.focus(); }
    else if (e.key === 'Home') { e.preventDefault(); rows[0]?.focus(); }
    else if (e.key === 'End') { e.preventDefault(); rows[rows.length - 1]?.focus(); }
    else if (e.key === 'Enter') { e.preventDefault(); keys.onActivate(id); }
    else if (e.key === 'F2' && !locked && keys.onEdit) { e.preventDefault(); keys.onEdit(id); }
    else if ((e.key === 'Delete' || (e.key === 'Backspace' && e.metaKey)) && !locked && keys.onDelete) { e.preventDefault(); keys.onDelete(id); }
}

interface ItemListProps<T extends { id: string; category?: string }> {
    logic: Logic<T>;
    locked: boolean;
    onRenameCategory?: (oldName: string, newName: string) => void;
    renderRow: (item: T, rowProps: RowProps) => React.ReactNode;
    keys: RowKeys;
}

/** Categorized list with collapsible groups, drag-and-drop and keyboard navigation. */
export function ItemList<T extends { id: string; category?: string }>({ logic, locked, onRenameCategory, renderRow, keys }: ItemListProps<T>) {
    const [dragId, setDragId] = useState<string | undefined>();
    const [overId, setOverId] = useState<string | undefined>();

    const rowProps = (item: T): RowProps => ({
        tabIndex: 0,
        'data-row': item.id,
        draggable: !locked,
        className: `${dragId === item.id ? 'is-dragging' : ''} ${overId === item.id && dragId !== item.id ? 'is-drop-before' : ''}`,
        onDragStart: e => { e.dataTransfer.setData('text/tf-item', item.id); e.dataTransfer.effectAllowed = 'move'; setDragId(item.id); },
        onDragEnd: () => { setDragId(undefined); setOverId(undefined); },
        onDragOver: e => { if (!locked && dragId) { e.preventDefault(); setOverId(item.id); } },
        onDragLeave: () => setOverId(o => o === item.id ? undefined : o),
        onDrop: e => {
            e.preventDefault();
            const id = e.dataTransfer.getData('text/tf-item');
            setDragId(undefined); setOverId(undefined);
            if (id) logic.moveItemTo(id, item.id);
        }
    });

    return (
        <div className="tf-list" role="list" onKeyDown={e => handleRowKeys(e, keys, locked, logic)}>
            {logic.sortedCategories.map((cat, i) => {
                const expanded = logic.expandedCategories[cat] !== false || !!logic.searchQuery.trim();
                return (
                    <section key={cat} className="tf-group">
                        <CategoryHeader category={cat} count={logic.groupedItems[cat].length} isExpanded={expanded}
                            isFirst={i === 0} isLast={i === logic.sortedCategories.length - 1} locked={locked}
                            onToggle={logic.toggleCategory} onMoveUp={logic.moveCategoryUp} onMoveDown={logic.moveCategoryDown}
                            onRename={onRenameCategory} onDropItem={id => logic.moveItemTo(id, undefined, cat === 'Uncategorized' ? '' : cat)} />
                        {expanded && <div className="tf-group__items">{logic.groupedItems[cat].map(item => <React.Fragment key={item.id}>{renderRow(item, rowProps(item))}</React.Fragment>)}</div>}
                    </section>
                );
            })}
        </div>
    );
}
