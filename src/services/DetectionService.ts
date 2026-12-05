import * as vscode from 'vscode';
import * as fs from 'fs/promises';
import * as path from 'path';
import { DetectedCommand } from '../shared/types';
import { log } from '../utils/logger';
import {
    composeCommands, detectPackageManager, gradleCommands, parseJustfile, parseMakefile, parsePackageScripts, parseTasksJson
} from '../utils/detect';

const WATCHED = '{package.json,Makefile,makefile,GNUmakefile,justfile,Justfile,.justfile,gradlew,gradlew.bat,build.gradle,build.gradle.kts,docker-compose.yml,docker-compose.yaml,compose.yml,compose.yaml,.vscode/tasks.json}';
const COMPOSE_FILES = ['compose.yaml', 'compose.yml', 'docker-compose.yml', 'docker-compose.yaml'];

/** Discovers runnable commands from common project files in the workspace root. */
export class DetectionService implements vscode.Disposable {
    private items: DetectedCommand[] = [];
    private emitter = new vscode.EventEmitter<void>();
    public readonly onDidChange = this.emitter.event;
    private disposables: vscode.Disposable[] = [];
    private timer: ReturnType<typeof setTimeout> | undefined;

    constructor(private rootPath: string) {
        const watcher = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(rootPath, WATCHED));
        const schedule = () => this.schedule();
        this.disposables.push(watcher, watcher.onDidChange(schedule), watcher.onDidCreate(schedule), watcher.onDidDelete(schedule),
            vscode.workspace.onDidChangeConfiguration(e => { if (e.affectsConfiguration('terminalFlow.detectCommands')) this.schedule(); }));
    }

    public get enabled() { return vscode.workspace.getConfiguration('terminalFlow').get<boolean>('detectCommands', true); }

    public get commands(): DetectedCommand[] { return this.enabled ? this.items : []; }

    public find(id: string) { return this.commands.find(c => c.id === id); }

    private schedule() {
        if (this.timer) clearTimeout(this.timer);
        this.timer = setTimeout(() => { void this.refresh(); }, 300);
    }

    private async read(name: string): Promise<string | undefined> {
        try { return await fs.readFile(path.join(this.rootPath, name), 'utf8'); } catch { return undefined; }
    }

    public async refresh(): Promise<DetectedCommand[]> {
        if (!this.enabled) { this.items = []; this.emitter.fire(); return []; }
        let files: string[] = [];
        try { files = await fs.readdir(this.rootPath); } catch (e) { log.info(`Detection skipped: ${(e as Error).message}`); }
        const has = (n: string) => files.includes(n);
        const found: DetectedCommand[] = [];

        const pkg = await this.read('package.json');
        if (pkg) found.push(...parsePackageScripts(pkg, detectPackageManager(files)));
        const makefile = ['GNUmakefile', 'makefile', 'Makefile'].find(has);
        if (makefile) found.push(...parseMakefile(await this.read(makefile) || ''));
        const justfile = ['justfile', 'Justfile', '.justfile'].find(has);
        if (justfile) found.push(...parseJustfile(await this.read(justfile) || ''));
        if (has('gradlew') || has('gradlew.bat')) found.push(...gradleCommands(process.platform === 'win32' ? '.\\gradlew.bat' : './gradlew'));
        else if (has('build.gradle') || has('build.gradle.kts')) found.push(...gradleCommands('gradle'));
        const compose = COMPOSE_FILES.find(has);
        if (compose) found.push(...composeCommands(compose));
        const tasks = await this.read('.vscode/tasks.json');
        if (tasks) found.push(...parseTasksJson(tasks));

        const seen = new Set<string>();
        this.items = found.filter(c => !seen.has(c.id) && seen.add(c.id));
        this.emitter.fire();
        return this.items;
    }

    public dispose() {
        if (this.timer) clearTimeout(this.timer);
        this.disposables.forEach(d => d.dispose());
        this.emitter.dispose();
    }
}
