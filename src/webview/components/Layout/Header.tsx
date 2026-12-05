import React from 'react';
import { Scope, Tab } from '../../types';
import { Icon, IconButton } from '../ui';

interface HeaderProps {
    tab: Tab;
    setTab: (tab: Tab) => void;
    scope: Scope;
    setScope: (scope: Scope) => void;
    counts: Record<Tab, number>;
    runningCount: number;
    locked: boolean;
    onToggleLock: () => void;
}

const TABS: { id: Tab; label: string; icon: string }[] = [
    { id: 'commands', label: 'Commands', icon: 'terminal' },
    { id: 'flows', label: 'Flows', icon: 'list-ordered' },
    { id: 'history', label: 'History', icon: 'history' }
];

/** Tabs, scope switch and lock toggle. */
export const Header: React.FC<HeaderProps> = ({ tab, setTab, scope, setScope, counts, runningCount, locked, onToggleLock }) => (
    <header className="tf-header">
        <div className="tf-tabs" role="tablist" aria-label="Sections">
            {TABS.map(t => (
                <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={`tf-tab ${tab === t.id ? 'is-active' : ''}`}
                    onClick={() => setTab(t.id)} title={t.label}>
                    <Icon name={t.id === 'history' && runningCount ? 'loading' : t.icon} className={t.id === 'history' && runningCount ? 'codicon-modifier-spin' : ''} />
                    <span className="tf-tab__label">{t.label}</span>
                    {counts[t.id] > 0 && <span className="tf-tab__count">{counts[t.id]}</span>}
                </button>
            ))}
        </div>
        <div className="tf-header__row">
            {tab !== 'history' ? (
                <div className="tf-segmented" role="radiogroup" aria-label="Scope">
                    {(['workspace', 'user'] as Scope[]).map(s => (
                        <button key={s} type="button" role="radio" aria-checked={scope === s} className={scope === s ? 'is-active' : ''} onClick={() => setScope(s)}
                            title={s === 'workspace' ? 'Stored in .terminal of this workspace' : 'Stored in your home folder, available in every workspace'}>
                            <Icon name={s === 'workspace' ? 'folder' : 'account'} />{s === 'workspace' ? 'Workspace' : 'Personal'}
                        </button>
                    ))}
                </div>
            ) : <span className="tf-header__spacer" />}
            <IconButton icon={locked ? 'lock' : 'unlock'} label={locked ? 'Unlock to edit' : 'Lock editing'} variant={locked ? 'default' : 'active'}
                onClick={onToggleLock} aria-pressed={!locked} />
        </div>
    </header>
);
