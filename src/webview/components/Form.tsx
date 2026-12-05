import React from 'react';
import { Button, IconButton } from './ui';

/** Shared form shell: sticky header with back button and sticky footer with save/cancel. */
export const FormShell: React.FC<{ title: string; onCancel: () => void; onSubmit: () => void; canSave: boolean; children: React.ReactNode }> = ({ title, onCancel, onSubmit, canSave, children }) => (
    <form className="tf-form" onSubmit={e => { e.preventDefault(); if (canSave) onSubmit(); }}
        onKeyDown={e => { if (e.key === 'Escape') onCancel(); if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && canSave) { e.preventDefault(); onSubmit(); } }}>
        <div className="tf-form__head">
            <IconButton icon="arrow-left" label="Back (Esc)" onClick={onCancel} />
            <h2>{title}</h2>
        </div>
        <div className="tf-form__body">{children}</div>
        <div className="tf-form__foot">
            <Button variant="secondary" onClick={onCancel}>Cancel</Button>
            <Button variant="primary" type="submit" disabled={!canSave} title="Save (Ctrl/Cmd+Enter)">Save</Button>
        </div>
    </form>
);

/** Editable list of KEY=value pairs. */
export const EnvEditor: React.FC<{ value: Record<string, string>; onChange: (v: Record<string, string>) => void }> = ({ value, onChange }) => {
    const entries = Object.entries(value);
    const set = (i: number, k: string, v: string) => {
        const next = entries.map((e, j) => (j === i ? [k, v] : e));
        onChange(Object.fromEntries(next));
    };
    return (
        <div className="tf-env">
            {entries.map(([k, v], i) => (
                <div className="tf-env__row" key={i}>
                    <input className={`tf-input tf-env__key ${k && !/^[A-Za-z_][A-Za-z0-9_]*$/.test(k) ? 'is-invalid' : ''}`} placeholder="NAME" value={k} aria-label="Variable name" onChange={e => set(i, e.target.value, v)} />
                    <span className="tf-env__eq">=</span>
                    <input className="tf-input" placeholder="value" value={v} aria-label="Variable value" onChange={e => set(i, k, e.target.value)} />
                    <IconButton icon="close" label="Remove variable" onClick={() => onChange(Object.fromEntries(entries.filter((_, j) => j !== i)))} />
                </div>
            ))}
            <Button variant="ghost" icon="add" onClick={() => { if (!('' in value)) onChange({ ...value, '': '' }); }}>Add variable</Button>
        </div>
    );
};

/** Strips empty or invalid env keys before saving. */
export const cleanEnv = (env: Record<string, string>) => {
    const out = Object.fromEntries(Object.entries(env).filter(([k]) => /^[A-Za-z_][A-Za-z0-9_]*$/.test(k)));
    return Object.keys(out).length ? out : undefined;
};
