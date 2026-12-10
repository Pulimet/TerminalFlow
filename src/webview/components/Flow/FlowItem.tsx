import React, { useState } from 'react';
import { Command, Flow } from '../../types';
import type { RunRecord } from '../../../shared/types';
import { Icon, IconButton, StatusIcon, Tag, vscodeContext } from '../ui';
import { isIntelliJ } from '../../vscodeApi';
import type { RowProps } from '../ItemList';
import { describeStep } from './steps';

interface FlowItemProps {
    flow: Flow;
    commands: Command[];
    locked: boolean;
    pinned: boolean;
    run?: RunRecord;
    rowProps?: Partial<RowProps>;
    onRun: (fromIndex?: number, only?: boolean) => void;
    onCopyStep: (text: string) => void;
    onStop: () => void;
    onTogglePin: () => void;
    onTag: (tag: string) => void;
    onExportAs: () => void;
    onEdit: () => void;
    onDelete: () => void;
    onDuplicate: () => void;
    onMove: () => void;
    onExport: () => void;
    moveLabel: string;
}

/** A flow row with an expandable step timeline showing live per-step status. */
export const FlowItem: React.FC<FlowItemProps> = ({ flow, commands, locked, pinned, run, rowProps = {}, onRun, onCopyStep, onStop, onTogglePin, onTag, onExportAs, onEdit, onDelete, onDuplicate, onMove, onExport, moveLabel }) => {
    const [open, setOpen] = useState(false);
    const running = run?.status === 'running';
    const expanded = open || running;
    const steps = flow.sequence.map(id => describeStep(id, commands));
    const missing = steps.filter(s => s.missing).length;
    const done = run?.steps?.filter(s => s && s !== 'running').length ?? 0;

    return (
        <div role="listitem" {...rowProps} className={`tf-row tf-row--flow ${rowProps.className ?? ''} ${running ? 'is-running' : ''}`}
            onDoubleClick={() => !locked && onEdit()}
            data-vscode-context={vscodeContext({ webviewSection: 'item', webviewItem: pinned ? 'flowPinned' : 'flow', itemId: flow.id })}>
            <div className="tf-row__main">
                <StatusIcon status={run?.status} exitCode={run?.exitCode} />
                <div className="tf-row__body">
                    <div className="tf-row__title">
                        <span className="tf-row__name">{flow.title}</span>
                        {pinned && <Icon name="pinned" className="tf-row__badge" title="Pinned" />}
                        {flow.continueOnError && <Icon name="debug-continue" className="tf-row__badge" title="Continues after failed steps" />}
                        {!!flow.retries && <span className="tf-row__meta" title={`Retries failed steps ${flow.retries} times`}><Icon name="refresh" />{flow.retries}</span>}
                        {missing > 0 && <Icon name="warning" className="tf-row__badge tf-row__badge--warn" title={`${missing} missing command${missing > 1 ? 's' : ''}`} />}
                    </div>
                    <button type="button" className="tf-row__steps-toggle" aria-expanded={expanded} onClick={e => { e.stopPropagation(); setOpen(!open); }}>
                        <Icon name={expanded ? 'chevron-down' : 'chevron-right'} />
                        {running ? `Step ${Math.min(done + 1, steps.length)} of ${steps.length}` : `${steps.length} step${steps.length === 1 ? '' : 's'}`}
                        {running && <span className="tf-progress" aria-hidden><span style={{ width: `${(done / Math.max(steps.length, 1)) * 100}%` }} /></span>}
                    </button>
                    {flow.description && <div className="tf-row__desc">{flow.description}</div>}
                    {!!flow.tags?.length && <div className="tf-row__tags">{flow.tags.map(t => <Tag key={t} onClick={() => onTag(t)}>#{t}</Tag>)}</div>}
                </div>
                <div className="tf-row__actions">
                    <IconButton icon={pinned ? 'pinned' : 'pin'} label={pinned ? 'Unpin' : 'Pin to top'} onClick={onTogglePin} className="tf-hover-only" />
                    {!isIntelliJ && <IconButton icon="export" label="Export as script, Markdown or GitHub Actions" onClick={onExportAs} className="tf-hover-only" />}
                    {!locked && <>
                        <IconButton icon="edit" label="Edit (F2)" onClick={onEdit} className="tf-hover-only" />
                        <IconButton icon="files" label="Duplicate" onClick={onDuplicate} className="tf-hover-only" />
                        <IconButton icon="arrow-swap" label={moveLabel} onClick={onMove} className="tf-hover-only" />
                        <IconButton icon="cloud-upload" label="Export" onClick={onExport} className="tf-hover-only" />
                        <IconButton icon="trash" label="Delete" variant="danger" onClick={onDelete} className="tf-hover-only" />
                    </>}
                    {running ? <IconButton icon="debug-stop" label="Stop" variant="danger" onClick={onStop} />
                        : <IconButton icon="play" label="Run flow (Enter)" variant="run" onClick={() => onRun()} />}
                </div>
            </div>
            {expanded && (
                <ol className="tf-timeline" onClick={e => e.stopPropagation()}>
                    {steps.map((s, i) => {
                        const status = run?.steps?.[i];
                        return (
                            <li key={i} className={`tf-timeline__step ${status ? `is-${status}` : ''} ${s.missing ? 'is-missing' : ''}`}>
                                <span className="tf-timeline__dot">{status ? <StatusIcon status={status} /> : <Icon name={s.icon} />}</span>
                                <span className="tf-timeline__text">
                                    <span className="tf-timeline__label">{s.label}</span>
                                    {s.detail && <code className="tf-timeline__detail">{s.detail}</code>}
                                </span>
                                <span className="tf-timeline__actions">
                                    {!running && !s.missing && <IconButton icon="play" label="Run only this step" variant="run" onClick={() => onRun(i, true)} />}
                                    {!running && !s.missing && <IconButton icon="arrow-down" label="Run from this step to the end" onClick={() => onRun(i)} />}
                                    {(s.editable === 'cmd' ? s.value : !s.editable && !s.missing ? s.detail : undefined) && <IconButton icon="copy" label="Copy command" onClick={() => onCopyStep((s.editable === 'cmd' ? s.value : s.detail)!)} />}
                                </span>
                            </li>
                        );
                    })}
                </ol>
            )}
        </div>
    );
};
