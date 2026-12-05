import React from 'react';
import { LockIcon, UnlockIcon, PlusIcon } from '../Icons';

interface HeaderProps {
    tab: 'commands' | 'flows';
    setTab: (tab: 'commands' | 'flows') => void;
    scope: 'workspace' | 'user';
    setScope: (scope: 'workspace' | 'user') => void;
    showAddButton: boolean;
    onAdd: () => void;
    locked: boolean;
    onToggleLock: () => void;
}

export const Header: React.FC<HeaderProps> = ({ tab, setTab, scope, setScope, showAddButton, onAdd, locked, onToggleLock }) => {
    return (
        <div className="header">
            <div className="tabs">
                <button
                    className={tab === 'commands' ? 'active' : ''}
                    onClick={() => setTab('commands')}
                >
                    Commands
                </button>
                <button
                    className={tab === 'flows' ? 'active' : ''}
                    onClick={() => setTab('flows')}
                >
                    Flows
                </button>
            </div>
            <div className="scope-toggle">
                <button
                    className={scope === 'workspace' ? 'active' : ''}
                    title="Items stored in this workspace's .terminal folder"
                    onClick={() => setScope('workspace')}
                >
                    Workspace
                </button>
                <button
                    className={scope === 'user' ? 'active' : ''}
                    title="Your personal items, available in every workspace"
                    onClick={() => setScope('user')}
                >
                    Personal
                </button>
            </div>
            <div className="header-actions">
                <button
                    className={`tf-btn lock-button ${locked ? '' : 'unlocked'}`}
                    onClick={onToggleLock}
                    aria-label={locked ? 'Enable editing' : 'Lock editing'}
                    aria-pressed={!locked}
                    title={locked ? 'Locked: click to enable editing' : 'Editing enabled: click to lock'}
                >
                    {locked ? <LockIcon /> : <UnlockIcon />}
                </button>
                {showAddButton && (
                    <button
                        className="add-button"
                        onClick={onAdd}
                        aria-label={`Add ${tab === 'commands' ? 'Command' : 'Flow'}`}
                        title={`Add ${tab === 'commands' ? 'Command' : 'Flow'}`}
                    >
                        <PlusIcon />
                    </button>
                )}
            </div>
        </div>
    );
};
