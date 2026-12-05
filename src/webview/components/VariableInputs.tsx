import React from 'react';
import type { VariableSpec } from '../../shared/variables';
import { requestPick } from '../hooks/useExtensionData';
import { IconButton } from './ui';

interface Props {
    specs: VariableSpec[];
    values: Record<string, string>;
    onChange: (name: string, value: string) => void;
    onSubmit: () => void;
}

/** Inline inputs for command variables: text, choice (select) and branch/file (with a host picker). */
export const VariableInputs: React.FC<Props> = ({ specs, values, onChange, onSubmit }) => (
    <div className="tf-vars" onClick={e => e.stopPropagation()}>
        {specs.map(spec => {
            const id = `var-${spec.name}`;
            const value = values[spec.name] ?? (spec.kind === 'choice' ? spec.options?.[0] ?? '' : spec.defaultValue ?? '');
            return (
                <div key={spec.name} className="tf-var">
                    <label htmlFor={id} className="tf-var__name">{spec.name}</label>
                    {spec.kind === 'choice' ? (
                        <select id={id} className="tf-input tf-select" value={value} onChange={e => onChange(spec.name, e.target.value)}>
                            {spec.options?.map(o => <option key={o} value={o}>{o}</option>)}
                        </select>
                    ) : (
                        <div className="tf-var__input">
                            <input id={id} className="tf-input" value={value} placeholder={spec.kind === 'text' ? spec.name : `${spec.kind}…`}
                                onChange={e => onChange(spec.name, e.target.value)}
                                onKeyDown={e => { e.stopPropagation(); if (e.key === 'Enter') onSubmit(); }} />
                            {(spec.kind === 'branch' || spec.kind === 'file') && (
                                <IconButton icon={spec.kind === 'branch' ? 'git-branch' : 'file'} label={`Pick ${spec.kind}`}
                                    onClick={async () => { const v = await requestPick({ type: 'pickVariable', name: spec.name, kind: spec.kind as 'branch' | 'file' }); if (v !== undefined) onChange(spec.name, v); }} />
                            )}
                        </div>
                    )}
                </div>
            );
        })}
    </div>
);

/** Fills in defaults so every variable has a value before running. */
export function resolveValues(specs: VariableSpec[], values: Record<string, string>): Record<string, string> {
    const out: Record<string, string> = {};
    for (const s of specs) out[s.name] = values[s.name] ?? (s.kind === 'choice' ? s.options?.[0] ?? '' : s.defaultValue ?? '');
    return out;
}
