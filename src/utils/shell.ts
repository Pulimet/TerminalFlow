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
 * Substitutes `$NAME` tokens with user supplied values.
 * Blank values are skipped so the shell can resolve them from the environment.
 * Values with control characters are rejected; values with shell metacharacters are quoted.
 */
export function interpolateVariables(command: string, variables: Record<string, string> | undefined, shell: ShellKind = 'posix'): string {
    let result = command;
    for (const [name, value] of Object.entries(variables || {})) {
        if (!value) continue;
        if (CONTROL_CHARS.test(value)) throw new Error(`Variable $${name} contains control characters.`);
        const safe = SAFE_VALUE.test(value) ? value : shellQuote(value, shell);
        result = result.replace(new RegExp(`\\$${name}(?!\\w)`, 'g'), () => safe);
    }
    return result;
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
