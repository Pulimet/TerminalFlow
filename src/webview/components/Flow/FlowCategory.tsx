import React from 'react';
import { Flow, Command } from '../../types';
import { FlowItem } from './FlowItem';
import { CategoryHeader } from '../CategoryHeader';

/**
 * Props for the FlowCategory component.
 */
interface FlowCategoryProps {
    category: string;
    flows: Flow[];
    commands: Command[];
    isExpanded: boolean;
    isFirst: boolean;
    isLast: boolean;
    onToggle: (category: string) => void;
    onRun: (id: string, fromIndex?: number) => void;
    onEdit: (flow: Flow) => void;
    onDelete: (id: string) => void;
    onMove: (id: string) => void;
    onRunCommand: (id: string) => void;
    onMoveCategoryUp: (category: string) => void;
    onMoveCategoryDown: (category: string) => void;
    onMoveFlowUp: (id: string) => void;
    onMoveFlowDown: (id: string) => void;
    onExport?: (id: string) => void;
    onDuplicate: (flow: Flow) => void;
    onCopy: (text: string) => void;
    onRenameCategory: (oldName: string, newName: string) => void;
    locked: boolean;
}

/**
 * Renders a category of flows with collapsible behavior.
 * @param props The component props.
 * @returns The rendered FlowCategory component.
 */
export const FlowCategory: React.FC<FlowCategoryProps> = ({
    category, flows, commands, isExpanded, isFirst, isLast, onToggle, onRun, onEdit, onDelete, onMove, onRunCommand,
    onMoveCategoryUp, onMoveCategoryDown, onMoveFlowUp, onMoveFlowDown, onExport, onDuplicate, onCopy, onRenameCategory, locked
}) => {
    return (
        <div className="category-group">
            <CategoryHeader
                category={category} count={flows.length} isExpanded={isExpanded}
                isFirst={isFirst} isLast={isLast} locked={locked} onToggle={onToggle}
                onMoveUp={onMoveCategoryUp} onMoveDown={onMoveCategoryDown} onRename={onRenameCategory}
            />
            {isExpanded && (
                <div className="category-items">
                    {flows.map((flow, index) => (
                        <FlowItem
                            key={flow.id}
                            flow={flow}
                            commands={commands}
                            isFirst={index === 0}
                            isLast={index === flows.length - 1}
                            onRun={onRun}
                            onEdit={onEdit}
                            onDelete={onDelete}
                            onMove={onMove}
                            onRunCommand={onRunCommand}
                            onMoveUp={onMoveFlowUp}
                            onMoveDown={onMoveFlowDown}
                            onExport={onExport}
                            onDuplicate={onDuplicate}
                            onCopy={onCopy}
                            locked={locked}
                        />
                    ))}
                </div>
            )}
        </div>
    );
};
