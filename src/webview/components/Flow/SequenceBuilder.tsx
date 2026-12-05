import React from 'react';
import { Command } from '../../types';
import { UpIcon, DownIcon, CloseIcon } from '../Icons';

/**
 * Props for the SequenceBuilder component.
 */
interface SequenceBuilderProps {
    sequence: string[];
    availableCommands: Command[];
    onMoveUp: (index: number) => void;
    onMoveDown: (index: number) => void;
    onRemove: (index: number) => void;
}

/**
 * Component for building detailed flow sequences.
 * @param props The component props.
 * @returns The rendered SequenceBuilder component.
 */
export const SequenceBuilder: React.FC<SequenceBuilderProps> = ({ sequence, availableCommands, onMoveUp, onMoveDown, onRemove }) => {
    const getEntryLabel = (id: string): string => {
        if (id.startsWith('__sleep:')) return `⏱ Sleep ${id.replace('__sleep:', '')}ms`;
        if (id.startsWith('__cmd:')) return `⌨ ${id.replace('__cmd:', '')}`;
        if (id.startsWith('__echo:')) return `💬 Echo: ${id.replace('__echo:', '')}`;
        return availableCommands.find(c => c.id === id)?.title || 'Unknown Command';
    };

    return (
        <div className="sequence-builder">
            <h4>Sequence</h4>
            <div className="sequence-list">
                {sequence.map((cmdId, index) => (
                    <div key={`${cmdId}-${index}`} className={`sequence-item ${cmdId.startsWith('__sleep:') ? 'sequence-sleep' : cmdId.startsWith('__echo:') ? 'sequence-echo' : cmdId.startsWith('__cmd:') ? 'sequence-custom' : ''}`}>
                        <span className="sequence-index">{index + 1}.</span>
                        <span className="sequence-title">{getEntryLabel(cmdId)}</span>
                        <div className="sequence-actions">
                            <button type="button" className="tf-btn tf-btn-sm" title="Move up" onClick={() => onMoveUp(index)} disabled={index === 0}><UpIcon size={12} /></button>
                            <button type="button" className="tf-btn tf-btn-sm" title="Move down" onClick={() => onMoveDown(index)} disabled={index === sequence.length - 1}><DownIcon size={12} /></button>
                            <button type="button" className="tf-btn tf-btn-sm tf-btn-danger" title="Remove" onClick={() => onRemove(index)}><CloseIcon size={12} /></button>
                        </div>
                    </div>
                ))}
                {sequence.length === 0 && <div className="empty-sequence">No commands added yet.</div>}
            </div>
        </div>
    );
};
