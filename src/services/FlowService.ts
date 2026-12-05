import { BaseService } from './BaseService';
import { Flow, Scope } from '../shared/types';

export { Flow };

export class FlowService extends BaseService<Flow> {
    constructor(workspaceDir: string, userTerminalDir?: string) {
        super(workspaceDir, 'flows.json', 'flowCategories.json', userTerminalDir);
    }

    public getFlows() { return this.getItems(); }
    public saveFlow(flow: Flow) { return this.saveItem(flow); }
    public deleteFlow(id: string) { return this.deleteItem(id); }
    public moveFlow(id: string, target: Scope) { return this.moveItem(id, target); }
    public setFlows(flows: Flow[]) { return this.setItems(flows); }
    public getFlowsByIds(ids: string[]) { return this.getItemsByIds(ids); }
    public importFlows(flows: Flow[]) { return this.importItems(flows); }
}
