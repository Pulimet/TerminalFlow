import React from 'react';
import { Command } from '../../types';
import { PlayIcon, CopyIcon, RunFromHereIcon } from '../Icons';

/**
 * Props for the FlowStep component.
 */
interface FlowStepProps {
    cmdId: string;
    index: number;
    command?: Command;
    onRunCommand: (id: string) => void;
    onRunFlowFromHere: (index: number) => void;
    onCopy: (text: string) => void;
}

/**
 * Renders a single step within a flow (command, sleep, or echo).
 * @param props The component props.
 * @returns The rendered FlowStep component.
 */
export const FlowStep: React.FC<FlowStepProps> = ({ cmdId, index, command, onRunCommand, onRunFlowFromHere, onCopy }) => {
    if (cmdId.startsWith('__sleep:')) {
        const ms = cmdId.replace('__sleep:', '');
        return (
            <div className="flow-step-item flow-step-sleep">
                <span className="flow-step-icon">⏱</span>
                <span className="flow-step-index">{index + 1}.</span>
                <div className="flow-step-details">
                    <span className="flow-step-name">Sleep</span>
                    <span className="flow-step-command">sleep {Number(ms) / 1000}s</span>
                </div>
                <div className="flow-step-actions">
                    <button className="tf-btn tf-btn-sm" title="Copy command" onClick={(e) => { e.stopPropagation(); onCopy(`sleep ${Number(ms) / 1000}s`); }}><CopyIcon size={12} /></button>
                </div>
            </div>
        );
    }

    if (cmdId.startsWith('__cmd:')) {
        const text = cmdId.replace('__cmd:', '');
        return (
            <div className="flow-step-item flow-step-custom">
                <span className="flow-step-icon">⌨</span>
                <span className="flow-step-index">{index + 1}.</span>
                <div className="flow-step-details">
                    <span className="flow-step-name">Custom command</span>
                    <span className="flow-step-command">{text}</span>
                </div>
                <div className="flow-step-actions">
                    <button className="tf-btn tf-btn-sm" title="Copy command" onClick={(e) => { e.stopPropagation(); onCopy(text); }}><CopyIcon size={12} /></button>
                    <button className="tf-btn tf-btn-sm" title="Run flow from here" onClick={(e) => { e.stopPropagation(); onRunFlowFromHere(index); }}><RunFromHereIcon size={12} /></button>
                </div>
            </div>
        );
    }

    if (cmdId.startsWith('__echo:')) {
        const text = cmdId.replace('__echo:', '');
        return (
            <div className="flow-step-item">
                <span className="flow-step-icon">💬</span>
                <span className="flow-step-index">{index + 1}.</span>
                <div className="flow-step-details">
                    <span className="flow-step-name">Echo</span>
                    <span className="flow-step-command">echo "{text}"</span>
                </div>
                <div className="flow-step-actions">
                    <button className="tf-btn tf-btn-sm" title="Copy command" onClick={(e) => { e.stopPropagation(); onCopy(`echo "${text}"`); }}><CopyIcon size={12} /></button>
                </div>
            </div>
        );
    }

    return (
        <div className="flow-step-item">
            <button className="tf-btn tf-btn-sm tf-btn-run" title="Run this command" onClick={() => onRunCommand(cmdId)}><PlayIcon size={12} /></button>
            <span className="flow-step-index">{index + 1}.</span>
            <div className="flow-step-details">
                <span className="flow-step-name">{command ? command.title : `Unknown`}</span>
                <span className="flow-step-command">{command ? command.command : cmdId}</span>
            </div>
            <div className="flow-step-actions">
                <button className="tf-btn tf-btn-sm" title="Copy command" onClick={(e) => { e.stopPropagation(); onCopy(command ? command.command : cmdId); }}><CopyIcon size={12} /></button>
                <button className="tf-btn tf-btn-sm" title="Run flow from here" onClick={(e) => { e.stopPropagation(); onRunFlowFromHere(index); }}><RunFromHereIcon size={12} /></button>
            </div>
        </div>
    );
};
