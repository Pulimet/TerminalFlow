import { BaseService } from './BaseService';
import { Command, Scope } from '../shared/types';

export { Command };

export class CommandService extends BaseService<Command> {
    constructor(workspaceDir: string, userTerminalDir?: string) {
        super(workspaceDir, 'commands.json', 'commandCategories.json', userTerminalDir);
    }

    public getCommands() { return this.getItems(); }
    public saveCommand(cmd: Command) { return this.saveItem(cmd); }
    public deleteCommand(id: string) { return this.deleteItem(id); }
    public moveCommand(id: string, target: Scope) { return this.moveItem(id, target); }
    public setCommands(cmds: Command[]) { return this.setItems(cmds); }
    public getCommandsByIds(ids: string[]) { return this.getItemsByIds(ids); }
    public importCommands(cmds: Command[]) { return this.importItems(cmds); }
}
