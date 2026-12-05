import React from 'react';
import { Command } from '../../types';
import { PlayIcon, EditIcon, CopyIcon, DuplicateIcon, TrashIcon, TransferIcon, ExportIcon } from '../Icons';

/**
 * Props for the CommandActions component.
 */
interface CommandActionsProps {
    command: Command;
    variables: string[];
    inputs: Record<string, string>;
    onRun: (id: string, interpolatedCommand?: string) => void;
    onEdit: (command: Command) => void;
    onDelete: (id: string) => void;
    onMove: (id: string) => void;
    onExport?: (id: string) => void;
    onDuplicate: (command: Command) => void;
    onCopy: (id: string, interpolatedCommand?: string) => void;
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
    const getInterpolatedCommand = () => {
        let result = command.command;
        variables.forEach(v => {
            const value = inputs[v];
            // Blank inputs keep $VAR so the shell resolves it from the system environment
            if (!value) return;
            result = result.replace(new RegExp(`\\$${v}(?!\\w)`, 'g'), () => value);
        });
        return result;
    };

    const handleRun = () => {
        onRun(command.id, variables.length ? getInterpolatedCommand() : undefined);
    };

    const handleCopy = () => {
        onCopy(command.id, variables.length ? getInterpolatedCommand() : undefined);
    };

    return (
        <div className="command-actions">
            <button className="tf-btn tf-btn-run" title="Run" onClick={handleRun}><PlayIcon /></button>
            <button className="tf-btn" title="Copy" onClick={handleCopy}><CopyIcon /></button>
            {!locked && (
                <>
                    <button className="tf-btn" title="Edit" onClick={() => onEdit(command)}><EditIcon /></button>
                    <button className="tf-btn" title="Duplicate" onClick={() => onDuplicate(command)}><DuplicateIcon /></button>
                    <button className="tf-btn" title="Transfer to other scope" onClick={() => onMove(command.id)}><TransferIcon /></button>
                    {onExport && <button className="tf-btn" title="Export" onClick={() => onExport(command.id)}><ExportIcon /></button>}
                    <button className="tf-btn tf-btn-danger" title="Delete" onClick={() => onDelete(command.id)}><TrashIcon /></button>
                </>
            )}
        </div>
    );
};
