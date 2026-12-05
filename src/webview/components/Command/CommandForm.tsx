import React, { useMemo, useState } from 'react';
import { Command } from '../../types';
import { parseVariables } from '../../../shared/variables';
import { parseTags } from '../../../shared/search';
import { Checkbox, Combobox, Field, Tag, useAutoFocus } from '../ui';
import { EnvEditor, FormShell, cleanEnv } from '../Form';

interface CommandFormProps {
    command?: Command;
    categories: string[];
    onSave: (command: Command) => void;
    onCancel: () => void;
}

/** Create or edit a command. */
export const CommandForm: React.FC<CommandFormProps> = ({ command, categories, onSave, onCancel }) => {
    const [title, setTitle] = useState(command?.title ?? '');
    const [text, setText] = useState(command?.command ?? '');
    const [description, setDescription] = useState(command?.description ?? '');
    const [category, setCategory] = useState(command?.category ?? '');
    const [tags, setTags] = useState((command?.tags ?? []).join(', '));
    const [cwd, setCwd] = useState(command?.cwd ?? '');
    const [env, setEnv] = useState<Record<string, string>>(command?.env ?? {});
    const [newTerminal, setNewTerminal] = useState(!!command?.runInNewTerminal);
    const [dangerous, setDangerous] = useState(!!command?.dangerous);
    const [showAdvanced, setShowAdvanced] = useState(!!(command?.cwd || (command?.env && Object.keys(command.env).length)));
    const titleRef = useAutoFocus<HTMLInputElement>();
    const vars = useMemo(() => parseVariables(text), [text]);

    const submit = () => onSave({
        ...command,
        id: command?.id ?? crypto.randomUUID(),
        title: title.trim(),
        command: text.trim(),
        description: description.trim(),
        category: category.trim(),
        tags: parseTags(tags),
        cwd: cwd.trim() || undefined,
        env: cleanEnv(env),
        runInNewTerminal: newTerminal || undefined,
        dangerous: dangerous || undefined
    });

    return (
        <FormShell title={command ? 'Edit command' : 'New command'} onCancel={onCancel} onSubmit={submit} canSave={!!title.trim() && !!text.trim()}>
            <Field label="Title" htmlFor="cmd-title">
                <input id="cmd-title" ref={titleRef} className="tf-input" value={title} onChange={e => setTitle(e.target.value)} placeholder="Build release" required />
            </Field>
            <Field label="Command" htmlFor="cmd-text" hint={<>Variables: <code>$NAME</code>, <code>{'${env:choice:dev|prod}'}</code>, <code>{'${branch:branch}'}</code>, <code>{'${path:file}'}</code>, <code>{'${msg:text:default}'}</code></>}>
                <textarea id="cmd-text" className="tf-input tf-textarea tf-mono" rows={3} value={text} onChange={e => setText(e.target.value)} placeholder="npm run build -- --mode ${mode:choice:dev|prod}" spellCheck={false} required />
                {vars.length > 0 && <div className="tf-chips">{vars.map(v => <Tag key={v.name} tone="accent">{v.name}{v.kind !== 'text' ? `: ${v.kind}` : ''}</Tag>)}</div>}
            </Field>
            <Field label="Description" htmlFor="cmd-desc">
                <input id="cmd-desc" className="tf-input" value={description} onChange={e => setDescription(e.target.value)} placeholder="Optional" />
            </Field>
            <div className="tf-form__grid">
                <Field label="Category" htmlFor="cmd-cat"><Combobox id="cmd-cat" value={category} onChange={setCategory} options={categories} placeholder="Uncategorized" /></Field>
                <Field label="Tags" htmlFor="cmd-tags" hint="Comma separated; search with #tag"><input id="cmd-tags" className="tf-input" value={tags} onChange={e => setTags(e.target.value)} placeholder="build, ci" /></Field>
            </div>
            <Checkbox checked={newTerminal} onChange={setNewTerminal} label="Run in a new terminal" />
            <Checkbox checked={dangerous} onChange={setDangerous} label="Ask for confirmation before running" hint="For destructive commands such as deploys or resets" />
            <button type="button" className="tf-disclosure" aria-expanded={showAdvanced} onClick={() => setShowAdvanced(s => !s)}>
                <i className={`codicon codicon-chevron-${showAdvanced ? 'down' : 'right'}`} />Working directory and environment
            </button>
            {showAdvanced && <>
                <Field label="Working directory" htmlFor="cmd-cwd" hint="Absolute or relative to the workspace folder">
                    <input id="cmd-cwd" className="tf-input tf-mono" value={cwd} onChange={e => setCwd(e.target.value)} placeholder="packages/app" />
                </Field>
                <Field label="Environment variables"><EnvEditor value={env} onChange={setEnv} /></Field>
            </>}
        </FormShell>
    );
};
