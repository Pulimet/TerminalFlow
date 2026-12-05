import React, { useState } from 'react';
import { Icon, IconButton } from './ui';

interface CategoryHeaderProps {
    category: string;
    count: number;
    isExpanded: boolean;
    isFirst: boolean;
    isLast: boolean;
    locked: boolean;
    onToggle: (category: string) => void;
    onMoveUp: (category: string) => void;
    onMoveDown: (category: string) => void;
    onRename?: (oldName: string, newName: string) => void;
    onDropItem?: (id: string) => void;
}

/** Collapsible category header with reorder, inline rename and drop target (unlocked only). */
export const CategoryHeader: React.FC<CategoryHeaderProps> = ({
    category, count, isExpanded, isFirst, isLast, locked, onToggle, onMoveUp, onMoveDown, onRename, onDropItem
}) => {
    const [editing, setEditing] = useState(false);
    const [name, setName] = useState(category);
    const [dragOver, setDragOver] = useState(false);

    const commit = () => {
        const next = name.trim();
        setEditing(false);
        if (next && next !== category) onRename?.(category, next);
    };

    return (
        <div className={`tf-cat ${dragOver ? 'is-drop-target' : ''}`}
            onDragOver={e => { if (!locked && onDropItem && e.dataTransfer.types.includes('text/tf-item')) { e.preventDefault(); setDragOver(true); } }}
            onDragLeave={() => setDragOver(false)}
            onDrop={e => { setDragOver(false); const id = e.dataTransfer.getData('text/tf-item'); if (id) { e.preventDefault(); onDropItem?.(id); } }}>
            {editing ? (
                <div className="tf-cat__rename">
                    <input className="tf-input" autoFocus value={name} aria-label="Category name" onChange={e => setName(e.target.value)}
                        onKeyDown={e => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') setEditing(false); }} />
                    <IconButton icon="check" label="Save name" onClick={commit} />
                    <IconButton icon="close" label="Cancel" onClick={() => setEditing(false)} />
                </div>
            ) : (
                <button type="button" className="tf-cat__toggle" aria-expanded={isExpanded} onClick={() => onToggle(category)}>
                    <Icon name={isExpanded ? 'chevron-down' : 'chevron-right'} />
                    <span className="tf-cat__title">{category}</span>
                    <span className="tf-cat__count">{count}</span>
                </button>
            )}
            {!locked && !editing && (
                <div className="tf-cat__actions">
                    {onRename && <IconButton icon="edit" label="Rename category" onClick={() => { setName(category); setEditing(true); }} />}
                    <IconButton icon="arrow-up" label="Move category up" disabled={isFirst} onClick={() => onMoveUp(category)} />
                    <IconButton icon="arrow-down" label="Move category down" disabled={isLast} onClick={() => onMoveDown(category)} />
                </div>
            )}
        </div>
    );
};
