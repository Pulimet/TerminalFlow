import { replaceVariables } from '../shared/variables';

export type ShellKind = 'posix' | 'powershell' | 'cmd';

export function detectShell(shellPath: string | undefined, platform: string = process.platform): ShellKind {
    const s = (shellPath || '').toLowerCase();
    if (/pwsh|powershell/.test(s)) return 'powershell';
    if (/(^|[\\/])cmd(\.exe)?$/.test(s)) return 'cmd';
    if (!s && platform === 'win32') return 'powershell';
    return 'posix';
}

/** Quotes a value as a single literal shell word. */
export function shellQuote(value: string, shell: ShellKind = 'posix'): string {
    if (shell === 'powershell') return `'${value.replace(/'/g, "''")}'`;
    if (shell === 'cmd') return `"${value.replace(/"/g, '""')}"`;
    return `'${value.replace(/'/g, `'\\''`)}'`;
}

const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;
const SAFE_VALUE = /^[A-Za-z0-9_@%+=:,./~-]*$/;

/**
 * Substitutes `$NAME` and `${NAME:kind:arg}` tokens with user supplied values (or a typed default).
 * Blank values are skipped so the shell can resolve them from the environment.
 * Values with control characters are rejected; values with shell metacharacters are quoted.
 */
export function interpolateVariables(command: string, variables: Record<string, string> | undefined, shell: ShellKind = 'posix'): string {
    const values = variables || {};
    return replaceVariables(command, spec => {
        const value = values[spec.name] || spec.defaultValue;
        if (!value) return undefined;
        if (CONTROL_CHARS.test(value)) throw new Error(`Variable $${spec.name} contains control characters.`);
        return SAFE_VALUE.test(value) ? value : shellQuote(value, shell);
    });
}

export function getChainSeparator(shell: ShellKind): string {
    return shell === 'powershell' ? '; ' : ' && ';
}

export function stripControl(text: string): string {
    return text.replace(/[\u0000-\u001f\u007f]/g, ' ');
}

/** Builds a command that prints a coloured "Running: title" line without evaluating the title. */
export function getEchoCommand(title: string, shell: ShellKind = 'posix'): string {
    const text = `Running: ${stripControl(title)}`;
    if (shell === 'powershell') return `Write-Host ${shellQuote(text, shell)} -ForegroundColor Cyan`;
    if (shell === 'cmd') return `echo ${text.replace(/[&|<>^%"]/g, ' ')}`;
    return `printf '\\033[36m%s\\033[0m\\n' ${shellQuote(text)}`;
}

export function getPlainEcho(text: string, shell: ShellKind = 'posix'): string {
    const t = stripControl(text);
    if (shell === 'powershell') return `Write-Host ${shellQuote(t, shell)}`;
    if (shell === 'cmd') return `echo ${t.replace(/[&|<>^%"]/g, ' ')}`;
    return `printf '%s\\n' ${shellQuote(t)}`;
}

export function getSleepCommand(ms: number, shell: ShellKind = 'posix'): string {
    if (shell === 'powershell') return `Start-Sleep -Milliseconds ${ms}`;
    if (shell === 'cmd') return `timeout /t ${Math.max(1, Math.ceil(ms / 1000))} /nobreak > nul`;
    return `sleep ${ms / 1000}`;
}

const SECRET_PATTERN = /(password|passwd|secret|token|api[_-]?key|authorization:\s*bearer)\s*[=:]\s*\S{6,}/i;
export function looksLikeSecret(command: string): boolean {
    return SECRET_PATTERN.test(command);
}

/** Separator that runs the next command regardless of the previous exit code. */
export function getSequenceSeparator(shell: ShellKind): string {
    return shell === 'cmd' ? ' & ' : '; ';
}

const ENV_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;
export const isValidEnvName = (name: string) => ENV_NAME.test(name);

/**
 * Wraps a command so it runs in `cwd` with extra environment variables, without
 * changing the directory of the shared terminal (POSIX uses a subshell).
 */
export function wrapWithCwdEnv(line: string, cwd: string | undefined, env: Record<string, string> | undefined, shell: ShellKind = 'posix'): string {
    const vars = Object.entries(env || {}).filter(([k]) => isValidEnvName(k));
    if (!cwd && !vars.length) return line;
    if (shell === 'powershell') {
        const parts = [...(cwd ? [`Push-Location ${shellQuote(cwd, shell)}`] : []), ...vars.map(([k, v]) => `$env:${k} = ${shellQuote(stripControl(v), shell)}`)];
        return `& { ${parts.join('; ')}; try { ${line} } finally { ${cwd ? 'Pop-Location' : ''} } }`;
    }
    if (shell === 'cmd') {
        const parts = [...(cwd ? [`pushd ${shellQuote(cwd, shell)}`] : []), ...vars.map(([k, v]) => `set "${k}=${stripControl(v).replace(/"/g, '')}"`)];
        return `${parts.join(' && ')} && ${line}${cwd ? ' & popd' : ''}`;
    }
    const parts = [...(cwd ? [`cd ${shellQuote(cwd)}`] : []), ...vars.map(([k, v]) => `export ${k}=${shellQuote(stripControl(v))}`)];
    return `(${parts.join(' && ')} && ${line})`;
}
