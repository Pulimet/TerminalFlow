import React, { useMemo } from 'react';
import { Command } from '../../types';
import type { DetectedCommand, RunRecord } from '../../../shared/types';
import { parseVariables } from '../../../shared/variables';
import { usePersistedState } from '../../hooks/usePersistedState';
import { Icon, IconButton, StatusIcon, Tag, vscodeContext } from '../ui';
import { VariableInputs, resolveValues } from '../VariableInputs';
import type { RowProps } from '../ItemList';

interface CommandItemProps {
    command: Command | DetectedCommand;
    locked: boolean;
    pinned: boolean;
    run?: RunRecord;
    rowProps?: Partial<RowProps>;
    onRun: (id: string, variables?: Record<string, string>) => void;
    onCopy: (id: string, variables?: Record<string, string>) => void;
    onStop: () => void;
    onTogglePin: () => void;
    onTag?: (tag: string) => void;
    onEdit?: () => void;
    onDelete?: () => void;
    onDuplicate?: () => void;
    onMove?: () => void;
    onExport?: () => void;
    onSaveDetected?: () => void;
    moveLabel?: string;
}

/** A single command row: status, title, command preview, tags, variables and hover actions. */
export const CommandItem: React.FC<CommandItemProps> = ({
    command, locked, pinned, run, rowProps = {}, onRun, onCopy, onStop, onTogglePin, onTag,
    onEdit, onDelete, onDuplicate, onMove, onExport, onSaveDetected, moveLabel
}) => {
    const detected = 'detected' in command ? command.detected : undefined;
    const specs = useMemo(() => parseVariables(command.command), [command.command]);
    const [values, setValues] = usePersistedState<Record<string, string>>(`tf-vars.${command.id}`, {});
    const vars = specs.length ? resolveValues(specs, values) : undefined;
    const running = run?.status === 'running';
    const run_ = () => onRun(command.id, vars);

    return (
        <div role="listitem" {...rowProps} className={`tf-row ${rowProps.className ?? ''} ${running ? 'is-running' : ''}`}
            onDoubleClick={() => !locked && onEdit?.()}
            data-vscode-context={vscodeContext({ webviewSection: 'item', webviewItem: detected ? 'detected' : pinned ? 'commandPinned' : 'command', itemId: command.id })}>
            <div className="tf-row__main">
                <StatusIcon status={run?.status} exitCode={run?.exitCode} />
                <div className="tf-row__body">
                    <div className="tf-row__title">
                        <span className="tf-row__name">{command.title}</span>
                        {pinned && <Icon name="pinned" className="tf-row__badge" title="Pinned" />}
                        {command.dangerous && <Icon name="warning" className="tf-row__badge tf-row__badge--warn" title="Asks for confirmation before running" />}
                        {command.runInNewTerminal && <Icon name="terminal-new" className="tf-row__badge" title="Runs in a new terminal" />}
                        {command.cwd && <span className="tf-row__meta" title={`Working directory: ${command.cwd}`}><Icon name="folder" />{command.cwd}</span>}
                    </div>
                    <code className="tf-row__cmd" title={command.command}>{command.command}</code>
                    {command.description && <div className="tf-row__desc">{command.description}</div>}
                    {!!command.tags?.length && <div className="tf-row__tags">{command.tags.map(t => <Tag key={t} onClick={onTag ? () => onTag(t) : undefined}>#{t}</Tag>)}</div>}
                </div>
                <div className="tf-row__actions">
                    {running
                        ? <IconButton icon="debug-stop" label="Stop" variant="danger" onClick={onStop} />
                        : <IconButton icon="play" label={detected ? 'Run' : 'Run (Enter)'} variant="run" onClick={run_} />}
                    <IconButton icon="copy" label="Copy to clipboard" onClick={() => onCopy(command.id, vars)} />
                    <IconButton icon={pinned ? 'pinned' : 'pin'} label={pinned ? 'Unpin' : 'Pin to top'} onClick={onTogglePin} className="tf-hover-only" />
                    {!locked && onSaveDetected && <IconButton icon="save" label="Save as custom command" onClick={onSaveDetected} />}
                    {!locked && onEdit && <>
                        <IconButton icon="edit" label="Edit (F2)" onClick={onEdit} className="tf-hover-only" />
                        <IconButton icon="files" label="Duplicate" onClick={onDuplicate} className="tf-hover-only" />
                        <IconButton icon="arrow-swap" label={moveLabel ?? 'Move'} onClick={onMove} className="tf-hover-only" />
                        <IconButton icon="cloud-upload" label="Export" onClick={onExport} className="tf-hover-only" />
                        <IconButton icon="trash" label="Delete" variant="danger" onClick={onDelete} className="tf-hover-only" />
                    </>}
                </div>
            </div>
            {specs.length > 0 && (
                <VariableInputs specs={specs} values={vars ?? {}} onChange={(n, v) => setValues({ ...values, [n]: v })} onSubmit={run_} />
            )}
        </div>
    );
};
