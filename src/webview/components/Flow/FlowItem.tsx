import React, { useState } from 'react';
import { Flow, Command } from '../../types';
import { FlowStep } from './FlowStep';
import { PlayIcon, EditIcon, CopyIcon, DuplicateIcon, TrashIcon, TransferIcon, ExportIcon, UpIcon, DownIcon } from '../Icons';

interface FlowItemProps {
    flow: Flow; commands: Command[]; isFirst: boolean; isLast: boolean;
    onRun: (id: string, fromIndex?: number) => void;
    onEdit: (flow: Flow) => void; onDelete: (id: string) => void;
    onMove: (id: string) => void; onRunCommand: (id: string) => void;
    onMoveUp: (id: string) => void; onMoveDown: (id: string) => void;
    onExport?: (id: string) => void; onDuplicate: (item: Flow) => void;
    onCopy: (text: string) => void;
    locked: boolean;
}

const getFlowScript = (flow: Flow, commands: Command[]) => flow.sequence.map(cmdId => {
    if (cmdId.startsWith('__sleep:')) {
        const ms = parseInt(cmdId.replace('__sleep:', ''), 10);
        return !isNaN(ms) && ms > 0 ? `echo "Sleeping ${ms}ms..." && sleep ${ms / 1000}` : '';
    }
    if (cmdId.startsWith('__echo:')) return `echo "${cmdId.replace('__echo:', '')}"`;
    if (cmdId.startsWith('__cmd:')) return cmdId.replace('__cmd:', '').trim();
    return commands.find(c => c.id === cmdId)?.command || '';
}).filter(Boolean).join(' && ');

export const FlowItem: React.FC<FlowItemProps> = (props) => {
    const { flow, commands, isFirst, isLast, onRun, onEdit, onDelete, onMove, onRunCommand, onMoveUp, onMoveDown, onExport, onDuplicate, onCopy, locked } = props;
    const [isExpanded, setIsExpanded] = useState(false);

    const handleCopyFlow = (e: React.MouseEvent) => {
        e.stopPropagation();
        const script = getFlowScript(flow, commands);
        if (script) onCopy(script);
    };

    return (
        <div className="flow-item-wrapper">
            <div className="flow-item">
                {!locked && (
                    <div className="move-left">
                        <div className="move-buttons">
                            <button className="tf-btn tf-btn-sm" title="Move up" disabled={isFirst} onClick={() => onMoveUp(flow.id)}><UpIcon size={12} /></button>
                            <button className="tf-btn tf-btn-sm" title="Move down" disabled={isLast} onClick={() => onMoveDown(flow.id)}><DownIcon size={12} /></button>
                        </div>
                    </div>
                )}
                <div className="flow-info">
                    <div className="flow-header"><span className="flow-title">{flow.title}</span></div>
                    <div className="flow-description">{flow.description}</div>
                </div>
                <div className="flow-right">
                    <div className="flow-actions">
                        <button className="tf-btn tf-btn-run" title="Run" onClick={() => onRun(flow.id)}><PlayIcon /></button>
                        <button className="tf-btn" title="Copy Flow Script" onClick={handleCopyFlow}><CopyIcon /></button>
                        {!locked && (
                            <>
                                <button className="tf-btn" title="Edit" onClick={() => onEdit(flow)}><EditIcon /></button>
                                <button className="tf-btn" title="Duplicate" onClick={() => onDuplicate(flow)}><DuplicateIcon /></button>
                                <button className="tf-btn" title="Transfer to other scope" onClick={() => onMove(flow.id)}><TransferIcon /></button>
                                {onExport && <button className="tf-btn" title="Export" onClick={() => onExport(flow.id)}><ExportIcon /></button>}
                                <button className="tf-btn tf-btn-danger" title="Delete" onClick={() => onDelete(flow.id)}><TrashIcon /></button>
                            </>
                        )}
                    </div>
                    <span className="flow-badge">{flow.sequence.length} steps</span>
                </div>
            </div>
            <div className="flow-item-footer">
                <span className={`flow-detail-toggle ${isExpanded ? 'expanded' : ''}`} onClick={() => setIsExpanded(!isExpanded)}>
                    {isExpanded ? '▾ Hide steps' : '▸ Show steps'}
                </span>
            </div>
            {isExpanded && flow.sequence.length > 0 && (
                <div className="flow-steps">
                    {flow.sequence.map((cmdId, index) => (
                        <FlowStep key={`${flow.id}-${index}`} cmdId={cmdId} index={index} command={commands.find(c => c.id === cmdId)}
                            onRunCommand={onRunCommand} onRunFlowFromHere={(idx) => onRun(flow.id, idx)} onCopy={onCopy} />
                    ))}
                </div>
            )}
        </div>
    );
};
