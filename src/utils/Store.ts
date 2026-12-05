import * as fs from 'fs/promises';
import * as path from 'path';
import { log } from './logger';

/**
 * JSON file storage with serialized access and atomic writes.
 * Files are created lazily on first write with owner-only permissions.
 */
export class Store<T> {
    private filePath: string;
    private queue: Promise<unknown> = Promise.resolve();

    constructor(private dirPath: string, private fileName: string, private defaultValue: T) {
        this.filePath = path.join(dirPath, fileName);
    }

    /** Runs tasks one at a time so read-modify-write cycles never interleave. */
    private enqueue<R>(task: () => Promise<R>): Promise<R> {
        const run = this.queue.then(task, task);
        this.queue = run.catch(() => undefined);
        return run;
    }

    private clone(): T { return JSON.parse(JSON.stringify(this.defaultValue)) as T; }

    private async readRaw(): Promise<T> {
        let content: string;
        try {
            content = await fs.readFile(this.filePath, 'utf8');
        } catch (error) {
            if ((error as NodeJS.ErrnoException).code === 'ENOENT') return this.clone();
            throw error;
        }
        if (!content.trim()) return this.clone();
        try {
            return JSON.parse(content) as T;
        } catch (error) {
            await this.backupCorrupt();
            throw error;
        }
    }

    private async backupCorrupt() {
        const backup = `${this.filePath}.${Date.now()}.bak`;
        try { await fs.copyFile(this.filePath, backup); } catch { /* best effort */ }
        log.error(`${this.fileName} is not valid JSON. A backup was saved to ${backup}.`, true);
    }

    private async writeRaw(data: T): Promise<void> {
        await fs.mkdir(this.dirPath, { recursive: true, mode: 0o700 });
        const tmp = `${this.filePath}.${process.pid}.${Date.now()}.tmp`;
        await fs.writeFile(tmp, JSON.stringify(data, null, 2), { mode: 0o600 });
        await fs.rename(tmp, this.filePath);
    }

    /** Reads the stored data, falling back to the default when missing or unreadable. */
    public read(): Promise<T> {
        return this.enqueue(async () => {
            try { return await this.readRaw(); } catch (error) {
                log.error(`Failed to read ${this.fileName}: ${error}`);
                return this.clone();
            }
        });
    }

    /** Atomically applies `fn` to the current data and persists the result. */
    public update(fn: (current: T) => T | Promise<T>): Promise<void> {
        return this.enqueue(async () => {
            try {
                let current: T;
                try { current = await this.readRaw(); } catch { current = this.clone(); }
                await this.writeRaw(await fn(current));
            } catch (error) {
                log.error(`Failed to save ${this.fileName}: ${error}`, true);
            }
        });
    }

    public write(data: T): Promise<void> { return this.update(() => data); }
}
