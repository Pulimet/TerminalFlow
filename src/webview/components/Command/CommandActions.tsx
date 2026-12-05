import React, { useState, useRef, useEffect } from 'react';
import { Command } from '../../types';
import { PlayIcon, EditIcon, CopyIcon, DuplicateIcon, TrashIcon, TransferIcon, ExportIcon, MoreIcon, CheckIcon } from '../Icons';

/**
 * Props for the CommandActions component.
 */
interface CommandActionsProps {
    command: Command;
    variables: string[];
    inputs: Record<string, string>;
    onRun: (id: string, variables?: Record<string, string>) => void;
    onEdit: (command: Command) => void;
    onDelete: (id: string) => void;
    onMove: (id: string) => void;
    onExport?: (id: string) => void;
    onDuplicate: (command: Command) => void;
    onCopy: (id: string, variables?: Record<string, string>) => void;
    locked: boolean;
}

/**
 * Renders the actions for a single command item.
 * @param props The component props.
 * @returns The rendered CommandActions component.
 */
export const CommandActions: React.FC<CommandActionsProps> = ({
    command, variables, inputs, onRun, onEdit, onDelete, onMove, onExport, onDuplicate, onCopy, locked
}) => {
    // Only the raw values are sent; the extension host performs the substitution safely.
    // Blank inputs are omitted so the shell resolves $VAR from the system environment.
    const getVariables = () => {
        const filled: Record<string, string> = {};
        variables.forEach(v => { if (inputs[v]) filled[v] = inputs[v]; });
        return variables.length ? filled : undefined;
    };

    const [ran, setRan] = useState(false);
    const [menuOpen, setMenuOpen] = useState(false);
    const timer = useRef<number | undefined>(undefined);
    useEffect(() => () => window.clearTimeout(timer.current), []);

    const emptyVars = variables.filter(v => !inputs[v]);
    const runTitle = emptyVars.length
        ? `Run (empty: ${emptyVars.map(v => '$' + v).join(', ')} will use system environment values)`
        : 'Run';

    const handleRun = () => {
        onRun(command.id, getVariables());
        setRan(true);
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => setRan(false), 1200);
    };
    const handleCopy = () => onCopy(command.id, getVariables());
    const afterMenu = (fn: () => void) => () => { setMenuOpen(false); fn(); };

    return (
        <div className="command-actions">
            <button
                className={`tf-btn tf-btn-run${ran ? ' ran' : ''}${emptyVars.length ? ' has-empty' : ''}`}
                title={runTitle}
                aria-label={runTitle}
                data-run-id={command.id}
                onClick={handleRun}
            >
                {ran ? <CheckIcon /> : <PlayIcon />}
            </button>
            <button className="tf-btn" title="Copy" onClick={handleCopy}><CopyIcon /></button>
            {!locked && (
                <>
                    <button className="tf-btn" title="Edit" onClick={() => onEdit(command)}><EditIcon /></button>
                    <button
                        className="tf-btn"
                        title="More actions"
                        aria-label="More actions"
                        aria-expanded={menuOpen}
                        onClick={() => setMenuOpen(o => !o)}
                    >
                        <MoreIcon />
                    </button>
                    {menuOpen && (
                        <div className="actions-menu">
                            <button className="tf-btn" title="Duplicate" onClick={afterMenu(() => onDuplicate(command))}><DuplicateIcon /></button>
                            <button className="tf-btn" title="Transfer to other scope" onClick={afterMenu(() => onMove(command.id))}><TransferIcon /></button>
                            {onExport && <button className="tf-btn" title="Export" onClick={afterMenu(() => onExport(command.id))}><ExportIcon /></button>}
                            <button className="tf-btn tf-btn-danger" title="Delete" onClick={afterMenu(() => onDelete(command.id))}><TrashIcon /></button>
                        </div>
                    )}
                </>
            )}
        </div>
    );
};
