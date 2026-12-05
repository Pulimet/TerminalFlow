export type { Scope, Tab, Command, Flow, Variables } from '../shared/types';
import type { Command } from '../shared/types';

/**
 * Props for command components.
 */
export interface Props {
    commands: Command[];
    onRun: (id: string) => void;
    onEdit: (command: Command) => void;
    onDelete: (id: string) => void;
}
