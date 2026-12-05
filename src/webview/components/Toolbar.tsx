import React, { forwardRef } from 'react';
import { Icon, IconButton } from './ui';

interface ToolbarProps {
    query: string;
    onQuery: (q: string) => void;
    placeholder: string;
    locked: boolean;
    onAdd?: () => void;
    addLabel?: string;
    onExpandAll: () => void;
    onCollapseAll: () => void;
    onImport?: () => void;
    onExport?: () => void;
}

/** Search field with list actions. `/` focuses the field from anywhere in the view. */
export const Toolbar = forwardRef<HTMLInputElement, ToolbarProps>(({ query, onQuery, placeholder, locked, onAdd, addLabel, onExpandAll, onCollapseAll, onImport, onExport }, ref) => (
    <div className="tf-toolbar">
        <div className="tf-search">
            <Icon name="search" className="tf-search__icon" />
            <input ref={ref} className="tf-input tf-search__input" type="search" value={query} placeholder={placeholder} aria-label="Search"
                onChange={e => onQuery(e.target.value)} onKeyDown={e => {
                    if (e.key === 'Escape') { onQuery(''); (e.target as HTMLInputElement).blur(); }
                    if (e.key === 'ArrowDown') { e.preventDefault(); document.querySelector<HTMLElement>('[data-row]')?.focus(); }
                }} />
            {query && <IconButton icon="close" label="Clear search" className="tf-search__clear" onClick={() => onQuery('')} />}
        </div>
        <div className="tf-toolbar__actions">
            <IconButton icon="expand-all" label="Expand all" onClick={onExpandAll} />
            <IconButton icon="collapse-all" label="Collapse all" onClick={onCollapseAll} />
            {!locked && onImport && <IconButton icon="cloud-download" label="Import" onClick={onImport} />}
            {!locked && onExport && <IconButton icon="cloud-upload" label="Export all" onClick={onExport} />}
            {!locked && onAdd && <IconButton icon="add" label={addLabel || 'Add'} variant="run" onClick={onAdd} />}
        </div>
    </div>
));
Toolbar.displayName = 'Toolbar';
