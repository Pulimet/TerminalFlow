import { Scope } from '../shared/types';
import { Store } from '../utils/Store';
import { cleanupCategories } from '../utils/categoryUtils';

export interface BaseItem { id: string; category?: string; source?: Scope; }

/** Shared persistence logic for items (commands, flows) stored per scope with a category order. */
export class BaseService<T extends BaseItem> {
    protected wsStore: Store<T[]>; protected userStore?: Store<T[]>;
    protected wsCatStore: Store<string[]>; protected userCatStore?: Store<string[]>;
    private listeners = new Set<() => void>();
    private lock: Promise<unknown> = Promise.resolve();

    constructor(wsDir: string, dataFile: string, catFile: string, userDir?: string) {
        this.wsStore = new Store<T[]>(wsDir, dataFile, []); this.wsCatStore = new Store<string[]>(wsDir, catFile, []);
        if (userDir) { this.userStore = new Store<T[]>(userDir, dataFile, []); this.userCatStore = new Store<string[]>(userDir, catFile, []); }
    }

    public onDidChange(cb: () => void) { this.listeners.add(cb); }
    public fireChange() { this.listeners.forEach(cb => cb()); }

    /** Serializes multi-store mutations and notifies listeners afterwards. */
    private exclusive<R>(task: () => Promise<R>): Promise<R> {
        const run = this.lock.then(task, task);
        this.lock = run.catch(() => undefined);
        return run.then(r => { this.fireChange(); return r; });
    }

    private itemStore(source?: Scope) { return source === 'user' && this.userStore ? this.userStore : this.wsStore; }

    public async getItems(): Promise<T[]> {
        const [ws, user] = await Promise.all([this.wsStore.read(), this.userStore ? this.userStore.read() : Promise.resolve([] as T[])]);
        return [
            ...ws.map(i => ({ ...i, source: 'workspace' as const })),
            ...user.map(i => ({ ...i, source: 'user' as const }))
        ] as T[];
    }

    private async syncCategories(isUser: boolean) {
        const items = await (isUser && this.userStore ? this.userStore : this.wsStore).read();
        const catStore = isUser && this.userCatStore ? this.userCatStore : this.wsCatStore;
        await catStore.update(order => cleanupCategories(order, items) ?? order);
    }

    private static upsert<I extends BaseItem>(list: I[], item: I): I[] {
        const idx = list.findIndex(i => i.id === item.id);
        if (idx !== -1) list[idx] = item; else list.push(item);
        return list;
    }

    private async doSave(item: T) {
        await this.itemStore(item.source).update(list => BaseService.upsert(list, item));
        await this.syncCategories(item.source === 'user' && !!this.userStore);
    }

    private async doDelete(id: string) {
        const item = (await this.getItems()).find(i => i.id === id);
        if (!item) return;
        await this.itemStore(item.source).update(list => list.filter(i => i.id !== id));
        await this.syncCategories(item.source === 'user' && !!this.userStore);
    }

    public saveItem(item: T) { return this.exclusive(() => this.doSave(item)); }
    public deleteItem(id: string) { return this.exclusive(() => this.doDelete(id)); }

    public moveItem(id: string, target: Scope) {
        return this.exclusive(async () => {
            const item = (await this.getItems()).find(i => i.id === id);
            if (!item || item.source === target) return;
            await this.doDelete(id);
            await this.doSave({ ...item, source: target } as T);
        });
    }

    public setItems(items: T[]) {
        return this.exclusive(async () => {
            await this.wsStore.write(items.filter(i => i.source !== 'user'));
            if (this.userStore) await this.userStore.write(items.filter(i => i.source === 'user'));
        });
    }

    public async getCategoryOrder(scope: Scope = 'workspace'): Promise<string[]> {
        return (scope === 'user' && this.userCatStore) ? this.userCatStore.read() : this.wsCatStore.read();
    }

    public saveCategoryOrder(order: string[], scope: Scope = 'workspace') {
        return this.exclusive(async () => {
            const isUser = scope === 'user' && !!this.userCatStore && !!this.userStore;
            const items = await (isUser ? this.userStore! : this.wsStore).read();
            const cats = new Set(items.map(i => i.category || 'Uncategorized'));
            await (isUser ? this.userCatStore! : this.wsCatStore).write(order.filter(c => cats.has(c)));
        });
    }

    public renameCategory(oldName: string, newName: string, scope: Scope = 'workspace') {
        return this.exclusive(async () => {
            const target = newName.trim();
            if (!target || target === oldName) return;
            const isUser = scope === 'user' && !!this.userStore;
            const store = isUser ? this.userStore! : this.wsStore;
            const catStore = isUser ? this.userCatStore! : this.wsCatStore;
            const matches = (i: T) => (i.category || 'Uncategorized') === oldName;
            let changed = false;
            await store.update(items => {
                if (!items.some(matches)) return items;
                changed = true;
                return items.map(i => matches(i) ? { ...i, category: target } : i);
            });
            if (!changed) return;
            await catStore.update(order => {
                const renamed = order.map(c => c === oldName ? target : c);
                return renamed.filter((c, idx) => renamed.indexOf(c) === idx);
            });
        });
    }

    public async getItemsByIds(ids: string[]): Promise<T[]> {
        const wanted = new Set(ids);
        return (await this.getItems()).filter(i => wanted.has(i.id));
    }

    public importItems(items: T[]) {
        return this.exclusive(async () => {
            const doImport = async (store: Store<T[]>, toImport: T[], isUser: boolean) => {
                if (!toImport.length) return;
                await store.update(current => toImport.reduce((list, item) => BaseService.upsert(list, item), current));
                await this.syncCategories(isUser);
            };
            await doImport(this.wsStore, items.filter(i => i.source !== 'user'), false);
            if (this.userStore) await doImport(this.userStore, items.filter(i => i.source === 'user'), true);
        });
    }
}
