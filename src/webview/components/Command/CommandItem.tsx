import React, { useState, useMemo, useRef } from 'react';
import { Command } from '../../types';
import { CommandInputs } from './CommandInputs';
import { CommandActions } from './CommandActions';
import { UpIcon, DownIcon } from '../Icons';

/**
 * Props for the CommandItem component.
 */
interface CommandItemProps {
    command: Command;
    isFirst: boolean;
    isLast: boolean;
    onRun: (id: string, variables?: Record<string, string>) => void;
    onEdit: (command: Command) => void;
    onDelete: (id: string) => void;
    onMove: (id: string) => void;
    onMoveUp: (id: string) => void;
    onMoveDown: (id: string) => void;
    onExport?: (id: string) => void;
    onDuplicate: (command: Command) => void;
    onCopy: (id: string, variables?: Record<string, string>) => void;
    locked: boolean;
}

/**
 * Renders a single command item in the list.
 * @param props The component props.
 * @returns The rendered CommandItem component.
 */
export const CommandItem: React.FC<CommandItemProps> = ({
    command, isFirst, isLast, onRun, onEdit, onDelete, onMove, onMoveUp, onMoveDown, onExport, onDuplicate, onCopy, locked
}) => {
    const rootRef = useRef<HTMLDivElement>(null);
    const [inputs, setInputs] = useState<Record<string, string>>({});

    const variables = useMemo(() => {
        const regex = /\$([a-zA-Z0-9_]+)/g;
        const matches = [...command.command.matchAll(regex)];
        return Array.from(new Set(matches.map(m => m[1])));
    }, [command.command]);

    const handleInputChange = (variable: string, value: string) => {
        setInputs(prev => ({ ...prev, [variable]: value }));
    };

    return (
        <div className="command-item" ref={rootRef}>
            {!locked && (
                <div className="move-left">
                    <div className="move-buttons">
                        <button className="tf-btn tf-btn-sm" title="Move up" disabled={isFirst} onClick={() => onMoveUp(command.id)}><UpIcon size={12} /></button>
                        <button className="tf-btn tf-btn-sm" title="Move down" disabled={isLast} onClick={() => onMoveDown(command.id)}><DownIcon size={12} /></button>
                    </div>
                </div>
            )}
            <div className="command-info">
                <div className="command-header">
                    <span className="command-title">{command.title}</span>
                </div>
                <div className="command-description">{command.description}</div>
                <div className="command-code">{command.command}</div>
                <CommandInputs
                    variables={variables}
                    inputs={inputs}
                    onInputChange={handleInputChange}
                    onSubmit={() => rootRef.current?.querySelector<HTMLButtonElement>('.tf-btn-run')?.click()}
                />
            </div>
            <CommandActions
                command={command}
                variables={variables}
                inputs={inputs}
                onRun={onRun}
                onEdit={onEdit}
                onDelete={onDelete}
                onMove={onMove}
                onExport={onExport}
                onDuplicate={onDuplicate}
                onCopy={onCopy}
                locked={locked}
            />
        </div>
    );
};
