import React from 'react';
import { Command } from '../../types';
import { CommandItem } from './CommandItem';
import { CategoryHeader } from '../CategoryHeader';

/**
 * Props for the CommandCategory component.
 */
interface CommandCategoryProps {
    category: string;
    commands: Command[];
    isExpanded: boolean;
    isFirst: boolean;
    isLast: boolean;
    onToggle: (category: string) => void;
    onRun: (id: string, variables?: Record<string, string>) => void;
    onEdit: (command: Command) => void;
    onDelete: (id: string) => void;
    onMove: (id: string) => void;
    onMoveCategoryUp: (category: string) => void;
    onMoveCategoryDown: (category: string) => void;
    onMoveCommandUp: (id: string) => void;
    onMoveCommandDown: (id: string) => void;
    onExport?: (id: string) => void;
    onDuplicate: (command: Command) => void;
    onCopy: (id: string, variables?: Record<string, string>) => void;
    onRenameCategory: (oldName: string, newName: string) => void;
    locked: boolean;
}

/**
 * Renders a category of commands with collapsible behavior.
 * @param props The component props.
 * @returns The rendered CommandCategory component.
 */
export const CommandCategory: React.FC<CommandCategoryProps> = ({
    category, commands, isExpanded, isFirst, isLast, onToggle, onRun, onEdit, onDelete, onMove,
    onMoveCategoryUp, onMoveCategoryDown, onMoveCommandUp, onMoveCommandDown, onExport, onDuplicate, onCopy, onRenameCategory, locked
}) => {
    return (
        <div className="category-group">
            <CategoryHeader
                category={category} count={commands.length} isExpanded={isExpanded}
                isFirst={isFirst} isLast={isLast} locked={locked} onToggle={onToggle}
                onMoveUp={onMoveCategoryUp} onMoveDown={onMoveCategoryDown} onRename={onRenameCategory}
            />
            {isExpanded && (
                <div className="category-items">
                    {commands.map((cmd, index) => (
                        <CommandItem
                            key={cmd.id}
                            command={cmd}
                            isFirst={index === 0}
                            isLast={index === commands.length - 1}
                            onRun={onRun}
                            onEdit={onEdit}
                            onDelete={onDelete}
                            onMove={onMove}
                            onMoveUp={onMoveCommandUp}
                            onMoveDown={onMoveCommandDown}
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
