import React, { useState } from 'react';
import { Command, Flow } from '../../types';
import { parseTags } from '../../../shared/search';
import { requestPick } from '../../hooks/useExtensionData';
import { Button, Checkbox, Combobox, EmptyState, Field, Icon, IconButton, useAutoFocus } from '../ui';
import { FormShell } from '../Form';
import { describeStep } from './steps';

interface FlowFormProps {
    flow?: Flow;
    commands: Command[];
    categories: string[];
    onSave: (flow: Flow) => void;
    onCancel: () => void;
}

/** Create or edit a flow; steps can be dragged, reordered with buttons and edited inline. */
export const FlowForm: React.FC<FlowFormProps> = ({ flow, commands, categories, onSave, onCancel }) => {
    const [title, setTitle] = useState(flow?.title ?? '');
    const [description, setDescription] = useState(flow?.description ?? '');
    const [category, setCategory] = useState(flow?.category ?? '');
    const [tags, setTags] = useState((flow?.tags ?? []).join(', '));
    const [sequence, setSequence] = useState<string[]>(flow?.sequence ?? []);
    const [newTerminal, setNewTerminal] = useState(!!flow?.runInNewTerminal);
    const [continueOnError, setContinueOnError] = useState(!!flow?.continueOnError);
    const [retries, setRetries] = useState(flow?.retries ?? 0);
    const [dragIndex, setDragIndex] = useState<number>();
    const [overIndex, setOverIndex] = useState<number>();
    const [adding, setAdding] = useState(false);
    const titleRef = useAutoFocus<HTMLInputElement>();

    const move = (from: number, to: number) => setSequence(s => {
        if (to < 0 || to >= s.length || from === to) return s;
        const next = [...s];
        const [item] = next.splice(from, 1);
        next.splice(to, 0, item);
        return next;
    });

    const addStep = async () => {
        setAdding(true);
        try {
            const step = await requestPick({ type: 'pickFlowStep' });
            if (step) setSequence(s => [...s, step]);
        } finally { setAdding(false); }
    };

    const submit = () => onSave({
        ...flow,
        id: flow?.id ?? crypto.randomUUID(),
        title: title.trim(),
        description: description.trim(),
        category: category.trim(),
        tags: parseTags(tags),
        sequence,
        runInNewTerminal: newTerminal || undefined,
        continueOnError: continueOnError || undefined,
        retries: retries > 0 ? retries : undefined
    });

    return (
        <FormShell title={flow ? 'Edit flow' : 'New flow'} onCancel={onCancel} onSubmit={submit} canSave={!!title.trim() && sequence.length > 0}>
            <Field label="Title" htmlFor="flow-title">
                <input id="flow-title" ref={titleRef} className="tf-input" value={title} onChange={e => setTitle(e.target.value)} placeholder="Release" required />
            </Field>
            <Field label="Description" htmlFor="flow-desc">
                <input id="flow-desc" className="tf-input" value={description} onChange={e => setDescription(e.target.value)} placeholder="Optional" />
            </Field>
            <div className="tf-form__grid">
                <Field label="Category" htmlFor="flow-cat"><Combobox id="flow-cat" value={category} onChange={setCategory} options={categories} placeholder="Uncategorized" /></Field>
                <Field label="Tags" htmlFor="flow-tags"><input id="flow-tags" className="tf-input" value={tags} onChange={e => setTags(e.target.value)} placeholder="release" /></Field>
            </div>

            <div className="tf-field">
                <div className="tf-field__label">Steps <span className="tf-field__count">{sequence.length}</span></div>
                {sequence.length === 0 ? (
                    <EmptyState icon="list-ordered" title="No steps yet">Add saved commands or special steps such as sleep, echo or a confirmation.</EmptyState>
                ) : (
                    <ol className="tf-steps">
                        {sequence.map((id, i) => {
                            const s = describeStep(id, commands);
                            return (
                                <li key={`${i}-${id}`} draggable
                                    className={`tf-step ${dragIndex === i ? 'is-dragging' : ''} ${overIndex === i && dragIndex !== i ? 'is-drop-before' : ''} ${s.missing ? 'is-missing' : ''}`}
                                    onDragStart={e => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/tf-step', String(i)); setDragIndex(i); }}
                                    onDragEnd={() => { setDragIndex(undefined); setOverIndex(undefined); }}
                                    onDragOver={e => { if (dragIndex !== undefined) { e.preventDefault(); setOverIndex(i); } }}
                                    onDrop={e => { e.preventDefault(); if (dragIndex !== undefined) move(dragIndex, i); setDragIndex(undefined); setOverIndex(undefined); }}>
                                    <Icon name="gripper" className="tf-step__grip" />
                                    <span className="tf-step__num">{i + 1}</span>
                                    <Icon name={s.icon} className="tf-step__icon" />
                                    {s.editable ? (
                                        <input className="tf-input tf-step__edit" aria-label={`Step ${i + 1} ${s.editable}`} value={s.value}
                                            type={s.editable === 'sleep' ? 'number' : 'text'} min={s.editable === 'sleep' ? 1 : undefined}
                                            onChange={e => setSequence(seq => seq.map((x, j) => j === i ? `__${s.editable}:${e.target.value}` : x))} />
                                    ) : (
                                        <span className="tf-step__text"><span className="tf-step__label">{s.label}</span>{s.detail && <code>{s.detail}</code>}</span>
                                    )}
                                    <span className="tf-step__actions">
                                        <IconButton icon="arrow-up" label="Move up" disabled={i === 0} onClick={() => move(i, i - 1)} />
                                        <IconButton icon="arrow-down" label="Move down" disabled={i === sequence.length - 1} onClick={() => move(i, i + 1)} />
                                        <IconButton icon="close" label="Remove step" onClick={() => setSequence(seq => seq.filter((_, j) => j !== i))} />
                                    </span>
                                </li>
                            );
                        })}
                    </ol>
                )}
                <Button variant="ghost" icon="add" onClick={addStep} disabled={adding}>{adding ? 'Choose a step…' : 'Add step'}</Button>
            </div>

            <Checkbox checked={newTerminal} onChange={setNewTerminal} label="Run in a new terminal" />
            <Checkbox checked={continueOnError} onChange={setContinueOnError} label="Continue after a failed step" />
            <Field label="Retries for failed steps" htmlFor="flow-retries" hint="Needs shell integration to detect failures">
                <input id="flow-retries" className="tf-input tf-input--narrow" type="number" min={0} max={5} value={retries} onChange={e => setRetries(Math.max(0, Math.min(5, Number(e.target.value) || 0)))} />
            </Field>
        </FormShell>
    );
};
