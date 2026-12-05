import React, { useState } from 'react';
import { UpIcon, DownIcon, EditIcon, CheckIcon, CloseIcon } from './Icons';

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
    onRename: (oldName: string, newName: string) => void;
}

/**
 * Collapsible category header with reorder and inline rename (unlocked only).
 */
export const CategoryHeader: React.FC<CategoryHeaderProps> = ({
    category, count, isExpanded, isFirst, isLast, locked, onToggle, onMoveUp, onMoveDown, onRename
}) => {
    const [editing, setEditing] = useState(false);
    const [name, setName] = useState(category);

    const startEdit = () => { setName(category); setEditing(true); };
    const commit = () => {
        const next = name.trim();
        setEditing(false);
        if (next && next !== category) onRename(category, next);
    };

    return (
        <div className="category-header" onClick={() => !editing && onToggle(category)}>
            <span className={`chevron ${isExpanded ? 'expanded' : ''}`}>›</span>
            {editing ? (
                <div className="category-rename" onClick={(e) => e.stopPropagation()}>
                    <input
                        autoFocus
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') commit();
                            if (e.key === 'Escape') setEditing(false);
                        }}
                    />
                    <button className="tf-btn" title="Save name" onClick={commit}><CheckIcon /></button>
                    <button className="tf-btn" title="Cancel" onClick={() => setEditing(false)}><CloseIcon /></button>
                </div>
            ) : (
                <>
                    <span className="category-title">{category}</span>
                    <span className="category-count">{count}</span>
                </>
            )}
            {!locked && !editing && (
                <div className="category-actions" onClick={(e) => e.stopPropagation()}>
                    <button className="tf-btn" title="Rename category" onClick={startEdit}><EditIcon /></button>
                    <button className="tf-btn" title="Move category up" disabled={isFirst} onClick={() => onMoveUp(category)}><UpIcon /></button>
                    <button className="tf-btn" title="Move category down" disabled={isLast} onClick={() => onMoveDown(category)}><DownIcon /></button>
                </div>
            )}
        </div>
    );
};
