export type VariableKind = 'text' | 'choice' | 'branch' | 'file';

export interface VariableSpec {
    name: string;
    kind: VariableKind;
    /** Options for `choice` variables. */
    options?: string[];
    /** Default value for `text` variables. */
    defaultValue?: string;
}

/**
 * Matches `${name}`, `${name:kind}`, `${name:kind:arg}` and plain `$name`.
 * Kinds: `text` (arg = default value), `choice` (arg = `a|b|c`), `branch`, `file`.
 */
export const VARIABLE_PATTERN = /\$\{(\w+)(?::(text|choice|branch|file)(?::([^}]*))?)?\}|\$(\w+)/g;

const toSpec = (m: RegExpMatchArray): VariableSpec => {
    if (m[4]) return { name: m[4], kind: 'text' };
    const kind = (m[2] || 'text') as VariableKind;
    const spec: VariableSpec = { name: m[1], kind };
    if (kind === 'choice') spec.options = (m[3] || '').split('|').map(s => s.trim()).filter(Boolean);
    if (kind === 'text' && m[3]) spec.defaultValue = m[3];
    return spec;
};

/** Returns the unique variables used in a command; the first typed declaration of a name wins. */
export function parseVariables(command: string): VariableSpec[] {
    const byName = new Map<string, VariableSpec>();
    for (const m of command.matchAll(VARIABLE_PATTERN)) {
        const spec = toSpec(m);
        const existing = byName.get(spec.name);
        if (!existing || (existing.kind === 'text' && !existing.defaultValue && (spec.kind !== 'text' || spec.defaultValue))) byName.set(spec.name, spec);
    }
    return [...byName.values()];
}

/**
 * Replaces each variable token using `resolve`. When it returns undefined, typed tokens fall back to
 * their default (or `$name` so the shell reads the environment) and plain tokens are kept as written.
 */
export function replaceVariables(command: string, resolve: (spec: VariableSpec) => string | undefined): string {
    return command.replace(VARIABLE_PATTERN, (...args) => {
        const m = args.slice(0, 5) as unknown as RegExpMatchArray;
        const token = args[0] as string;
        const spec = toSpec(m);
        const value = resolve(spec);
        if (value !== undefined) return value;
        if (m[4] || (!m[2] && !m[3])) return token;
        return `$${spec.name}`;
    });
}
