import { Command, Flow } from '../shared/types';

export type ExportFormat = 'shell' | 'markdown' | 'github';

type Lookup = (id: string) => Command | undefined;

interface ExportStep { kind: 'command' | 'sleep' | 'echo' | 'custom' | 'confirm' | 'missing'; text: string; title?: string; cwd?: string; env?: Record<string, string>; }

const posixQuote = (v: string) => `'${v.replace(/'/g, `'\\''`)}'`;

export function describeSteps(flow: Flow, lookup: Lookup): ExportStep[] {
    return flow.sequence.map(id => {
        if (id.startsWith('__sleep:')) return { kind: 'sleep', text: id.slice(8) };
        if (id.startsWith('__echo:')) return { kind: 'echo', text: id.slice(7) };
        if (id.startsWith('__cmd:')) return { kind: 'custom', text: id.slice(6).trim() };
        if (id.startsWith('__confirm:')) return { kind: 'confirm', text: id.slice(10).trim() };
        const c = lookup(id);
        return c ? { kind: 'command', text: c.command, title: c.title, cwd: c.cwd, env: c.env } : { kind: 'missing', text: id };
    });
}

const withCwdEnv = (s: ExportStep) => {
    const parts = [...(s.cwd ? [`cd ${posixQuote(s.cwd)}`] : []), ...Object.entries(s.env || {}).map(([k, v]) => `export ${k}=${posixQuote(v)}`)];
    return parts.length ? `(${[...parts, s.text].join(' && ')})` : s.text;
};

export function toShellScript(flow: Flow, lookup: Lookup): string {
    const lines = ['#!/usr/bin/env bash', `# ${flow.title}`, ...(flow.description ? [`# ${flow.description}`] : []), flow.continueOnError ? 'set -u' : 'set -euo pipefail', ''];
    for (const s of describeSteps(flow, lookup)) {
        switch (s.kind) {
            case 'sleep': lines.push(`sleep ${(Number(s.text) || 0) / 1000}`); break;
            case 'echo': lines.push(`echo ${posixQuote(s.text)}`); break;
            case 'confirm': lines.push(`read -r -p ${posixQuote(`${s.text || 'Continue?'} [y/N] `)} reply && [[ "$reply" == [yY]* ]] || exit 1`); break;
            case 'missing': lines.push(`# Missing command: ${s.text}`); break;
            case 'command': lines.push(`# ${s.title}`, withCwdEnv(s)); break;
            default: lines.push(s.text);
        }
    }
    return lines.join('\n') + '\n';
}

export function toMarkdown(flow: Flow, lookup: Lookup): string {
    const out = [`# ${flow.title}`, '', ...(flow.description ? [flow.description, ''] : [])];
    describeSteps(flow, lookup).forEach((s, i) => {
        const n = `${i + 1}.`;
        switch (s.kind) {
            case 'sleep': out.push(`${n} Wait ${s.text} ms`); break;
            case 'echo': out.push(`${n} Print: ${s.text}`); break;
            case 'confirm': out.push(`${n} Confirm: ${s.text || 'Continue?'}`); break;
            case 'missing': out.push(`${n} Missing command \`${s.text}\``); break;
            default: out.push(`${n} ${s.title || 'Run'}`, '', '   ```sh', ...withCwdEnv(s).split('\n').map(l => `   ${l}`), '   ```');
        }
    });
    return out.join('\n') + '\n';
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'flow';
const yamlBlock = (text: string, indent: string) => text.split('\n').map(l => `${indent}${l}`).join('\n');

export function toGithubActions(flow: Flow, lookup: Lookup): string {
    const out = [`name: ${JSON.stringify(flow.title)}`, 'on: workflow_dispatch', 'jobs:', `  ${slug(flow.title)}:`, '    runs-on: ubuntu-latest', '    steps:', '      - uses: actions/checkout@v4'];
    for (const s of describeSteps(flow, lookup)) {
        if (s.kind === 'confirm' || s.kind === 'missing') { out.push(`      # Skipped ${s.kind} step: ${s.text}`); continue; }
        const run = s.kind === 'sleep' ? `sleep ${(Number(s.text) || 0) / 1000}` : s.kind === 'echo' ? `echo ${posixQuote(s.text)}` : s.text;
        out.push(`      - name: ${JSON.stringify(s.title || (s.kind === 'custom' ? s.text.split('\n')[0].slice(0, 60) : s.kind))}`);
        if (s.cwd) out.push(`        working-directory: ${JSON.stringify(s.cwd)}`);
        if (s.env && Object.keys(s.env).length) out.push('        env:', ...Object.entries(s.env).map(([k, v]) => `          ${k}: ${JSON.stringify(v)}`));
        if (flow.continueOnError) out.push('        continue-on-error: true');
        out.push('        run: |', yamlBlock(run, '          '));
    }
    return out.join('\n') + '\n';
}

export function exportFlow(format: ExportFormat, flow: Flow, lookup: Lookup): { content: string; language: string } {
    switch (format) {
        case 'markdown': return { content: toMarkdown(flow, lookup), language: 'markdown' };
        case 'github': return { content: toGithubActions(flow, lookup), language: 'yaml' };
        default: return { content: toShellScript(flow, lookup), language: 'shellscript' };
    }
}
