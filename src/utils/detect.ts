import { DetectedCommand, DetectedSource } from '../shared/types';

export type PackageManager = 'npm' | 'yarn' | 'pnpm' | 'bun';

const CATEGORY: Record<DetectedSource, string> = {
    npm: 'npm scripts', make: 'Makefile', just: 'justfile', gradle: 'Gradle', compose: 'Docker Compose', task: 'VS Code tasks'
};

const make = (source: DetectedSource, name: string, command: string, description = '', extra: Partial<DetectedCommand> = {}): DetectedCommand => ({
    id: `detected:${source}:${name}`, title: name, description, category: CATEGORY[source], command, detected: source, source: 'workspace', ...extra
});

/** Picks the package manager from the lockfiles present in the folder. */
export function detectPackageManager(files: string[]): PackageManager {
    if (files.includes('pnpm-lock.yaml')) return 'pnpm';
    if (files.includes('yarn.lock')) return 'yarn';
    if (files.includes('bun.lockb') || files.includes('bun.lock')) return 'bun';
    return 'npm';
}

export function parsePackageScripts(json: string, pm: PackageManager): DetectedCommand[] {
    let scripts: unknown;
    try { scripts = JSON.parse(json)?.scripts; } catch { return []; }
    if (typeof scripts !== 'object' || scripts === null) return [];
    return Object.entries(scripts as Record<string, unknown>)
        .filter(([, v]) => typeof v === 'string')
        .map(([name, body]) => make('npm', name, pm === 'npm' ? `npm run ${name}` : `${pm} run ${name}`, body as string));
}

/** Returns explicit Makefile targets, skipping special, pattern and variable targets. */
export function parseMakefile(text: string): DetectedCommand[] {
    const names = new Set<string>();
    for (const line of text.split(/\r?\n/)) {
        const m = /^([A-Za-z0-9][\w.-]*(?:\s+[A-Za-z0-9][\w.-]*)*)\s*:(?!=)/.exec(line);
        if (!m) continue;
        m[1].split(/\s+/).forEach(n => names.add(n));
    }
    return [...names].map(n => make('make', n, `make ${n}`));
}

/** Returns justfile recipes; recipes starting with `_` are private and skipped. */
export function parseJustfile(text: string): DetectedCommand[] {
    const out: DetectedCommand[] = [];
    let doc = '';
    for (const line of text.split(/\r?\n/)) {
        const comment = /^#\s?(.*)$/.exec(line);
        if (comment) { doc = comment[1]; continue; }
        const m = /^@?([A-Za-z][\w-]*)(?:\s+[^:=]*)?:(?!=)/.exec(line);
        if (m && !line.startsWith('_') && !['set', 'export', 'alias', 'import', 'mod'].includes(m[1])) {
            const hasParams = /^@?[A-Za-z][\w-]*\s+[^:]+:/.test(line);
            out.push(make('just', m[1], hasParams ? `just ${m[1]} \${args}` : `just ${m[1]}`, doc));
        }
        doc = '';
    }
    return out;
}

export function gradleCommands(wrapper: string): DetectedCommand[] {
    return ['build', 'test', 'clean', 'assemble', 'check', 'tasks'].map(t => make('gradle', t, `${wrapper} ${t}`));
}

export function composeCommands(file: string): DetectedCommand[] {
    const f = file === 'docker-compose.yml' || file === 'compose.yaml' ? '' : ` -f ${file}`;
    return [['up', 'up -d'], ['down', 'down'], ['logs', 'logs -f'], ['ps', 'ps'], ['build', 'build']]
        .map(([name, args]) => make('compose', name, `docker compose${f} ${args}`));
}

/** Removes `//` and block comments plus trailing commas, outside strings. */
export function stripJsonc(text: string): string {
    let out = '';
    for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (ch === '"') {
            let j = i + 1;
            while (j < text.length && text[j] !== '"') j += text[j] === '\\' ? 2 : 1;
            out += text.slice(i, j + 1);
            i = j;
        } else if (ch === '/' && text[i + 1] === '/') {
            while (i < text.length && text[i] !== '\n') i++;
            out += '\n';
        } else if (ch === '/' && text[i + 1] === '*') {
            i = text.indexOf('*/', i + 2);
            if (i < 0) break;
            i++;
        } else out += ch;
    }
    return out.replace(/,(\s*[}\]])/g, '$1');
}

export function parseTasksJson(text: string): DetectedCommand[] {
    let tasks: unknown;
    try { tasks = JSON.parse(stripJsonc(text))?.tasks; } catch { return []; }
    if (!Array.isArray(tasks)) return [];
    return tasks
        .filter(t => t && typeof t.label === 'string')
        .map(t => make('task', t.label, [t.command, ...(Array.isArray(t.args) ? t.args : [])].filter(x => typeof x === 'string').join(' ') || t.label,
            typeof t.detail === 'string' ? t.detail : '', { taskLabel: t.label }));
}
