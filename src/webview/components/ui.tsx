import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { RunStatus } from '../../shared/types';

export const Icon: React.FC<{ name: string; className?: string; title?: string }> = ({ name, className = '', title }) => (
    <i className={`codicon codicon-${name} ${className}`} aria-hidden={title ? undefined : true} title={title} />
);

interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
    icon: string;
    label: string;
    variant?: 'default' | 'run' | 'danger' | 'active';
}

/** Square toolbar button with a codicon and an accessible label. */
export const IconButton: React.FC<IconButtonProps> = ({ icon, label, variant = 'default', className = '', ...rest }) => (
    <button type="button" className={`tf-icon-btn tf-icon-btn--${variant} ${className}`} data-tip={label} aria-label={label} {...rest}>
        <Icon name={icon} />
    </button>
);

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
    variant?: 'primary' | 'secondary' | 'ghost';
    icon?: string;
}

export const Button: React.FC<ButtonProps> = ({ variant = 'secondary', icon, children, className = '', type = 'button', ...rest }) => (
    <button type={type} className={`tf-btn tf-btn--${variant} ${className}`} {...rest}>
        {icon && <Icon name={icon} />}{children}
    </button>
);

const STATUS_ICON: Record<RunStatus, { icon: string; label: string }> = {
    running: { icon: 'loading', label: 'Running' },
    success: { icon: 'pass-filled', label: 'Succeeded' },
    failed: { icon: 'error', label: 'Failed' },
    unknown: { icon: 'circle-filled', label: 'Sent to terminal (exit code unavailable)' },
    cancelled: { icon: 'circle-slash', label: 'Cancelled' }
};

export const StatusIcon: React.FC<{ status?: RunStatus; exitCode?: number }> = ({ status, exitCode }) => {
    if (!status) return <span className="tf-status tf-status--none" aria-hidden />;
    const { icon, label } = STATUS_ICON[status];
    const title = exitCode && status === 'failed' ? `${label} (exit ${exitCode})` : label;
    return <span className={`tf-status tf-status--${status}`} title={title} role="img" aria-label={title}><Icon name={icon} className={status === 'running' ? 'codicon-modifier-spin' : ''} /></span>;
};

export const Field: React.FC<{ label: string; hint?: React.ReactNode; children: React.ReactNode; htmlFor?: string }> = ({ label, hint, children, htmlFor }) => (
    <div className="tf-field">
        <label className="tf-field__label" htmlFor={htmlFor}>{label}</label>
        {children}
        {hint && <div className="tf-field__hint">{hint}</div>}
    </div>
);

export const Checkbox: React.FC<{ checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }> = ({ checked, onChange, label, hint }) => (
    <label className="tf-checkbox">
        <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} />
        <span className="tf-checkbox__box"><Icon name="check" /></span>
        <span className="tf-checkbox__text">{label}{hint && <span className="tf-checkbox__hint">{hint}</span>}</span>
    </label>
);

/** Text input with a filtered suggestion popup (keyboard accessible). */
export const Combobox: React.FC<{ id?: string; value: string; onChange: (v: string) => void; options: string[]; placeholder?: string }> = ({ id, value, onChange, options, placeholder }) => {
    const [open, setOpen] = useState(false);
    const [active, setActive] = useState(0);
    const listId = useId();
    const filtered = useMemo(() => options.filter(o => o.toLowerCase().includes(value.toLowerCase()) && o !== value).slice(0, 8), [options, value]);
    const choose = (v: string) => { onChange(v); setOpen(false); };
    return (
        <div className="tf-combobox">
            <input id={id} className="tf-input" value={value} placeholder={placeholder} role="combobox" aria-expanded={open && filtered.length > 0} aria-controls={listId} autoComplete="off"
                onChange={e => { onChange(e.target.value); setOpen(true); setActive(0); }}
                onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 120)}
                onKeyDown={e => {
                    if (!open || !filtered.length) { if (e.key === 'ArrowDown') setOpen(true); return; }
                    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(a => (a + 1) % filtered.length); }
                    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(a => (a - 1 + filtered.length) % filtered.length); }
                    else if (e.key === 'Enter') { e.preventDefault(); choose(filtered[active]); }
                    else if (e.key === 'Escape') setOpen(false);
                }} />
            {open && filtered.length > 0 && (
                <ul className="tf-combobox__list" id={listId} role="listbox">
                    {filtered.map((o, i) => (
                        <li key={o} role="option" aria-selected={i === active} className={i === active ? 'is-active' : ''} onMouseDown={e => { e.preventDefault(); choose(o); }}>{o}</li>
                    ))}
                </ul>
            )}
        </div>
    );
};

export const EmptyState: React.FC<{ icon: string; title: string; children?: React.ReactNode; actions?: React.ReactNode }> = ({ icon, title, children, actions }) => (
    <div className="tf-empty">
        <Icon name={icon} className="tf-empty__icon" />
        <div className="tf-empty__title">{title}</div>
        {children && <div className="tf-empty__text">{children}</div>}
        {actions && <div className="tf-empty__actions">{actions}</div>}
    </div>
);

export const Skeleton: React.FC<{ rows?: number }> = ({ rows = 5 }) => (
    <div className="tf-skeleton" aria-label="Loading" role="status">
        <div className="tf-skeleton__bar tf-skeleton__bar--head" />
        {Array.from({ length: rows }, (_, i) => (
            <div key={i} className="tf-skeleton__row"><div className="tf-skeleton__bar" style={{ width: `${55 + ((i * 17) % 35)}%` }} /><div className="tf-skeleton__bar tf-skeleton__bar--sub" /></div>
        ))}
    </div>
);

export const Tag: React.FC<{ children: React.ReactNode; onClick?: () => void; tone?: 'default' | 'accent' | 'warn' }> = ({ children, onClick, tone = 'default' }) =>
    onClick
        ? <button type="button" className={`tf-tag tf-tag--${tone} tf-tag--clickable`} onClick={e => { e.stopPropagation(); onClick(); }}>{children}</button>
        : <span className={`tf-tag tf-tag--${tone}`}>{children}</span>;

/** Focuses the element when `when` becomes true. */
export function useAutoFocus<T extends HTMLElement>(when = true) {
    const ref = useRef<T>(null);
    useEffect(() => { if (when) ref.current?.focus(); }, [when]);
    return ref;
}

export const vscodeContext = (ctx: Record<string, string | boolean>) => JSON.stringify({ preventDefaultContextMenuItems: true, ...ctx });

export const formatDuration = (ms = 0) => ms < 1000 ? `${ms}ms` : ms < 60_000 ? `${(ms / 1000).toFixed(1)}s` : `${Math.floor(ms / 60_000)}m ${Math.round((ms % 60_000) / 1000)}s`;

export function timeAgo(ts: number, now = Date.now()) {
    const s = Math.max(0, Math.round((now - ts) / 1000));
    if (s < 60) return 'just now';
    if (s < 3600) return `${Math.floor(s / 60)}m ago`;
    if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
    return `${Math.floor(s / 86400)}d ago`;
}

/** Fixed-position tooltip for any element with `data-tip` or `title`; native titles do not render in every host (e.g. the IntelliJ embedded browser). */
export const TooltipHost: React.FC = () => {
    const [tip, setTip] = useState<{ text: string; x: number; y: number; below: boolean } | null>(null);
    useEffect(() => {
        let timer: number | undefined;
        const find = (t: EventTarget | null) => {
            const el = (t as Element | null)?.closest?.('[data-tip], [title]') as HTMLElement | null;
            if (el?.hasAttribute('title')) { el.dataset.tip = el.getAttribute('title') ?? ''; el.removeAttribute('title'); }
            return el?.dataset.tip ? el : null;
        };
        const over = (e: MouseEvent) => {
            window.clearTimeout(timer);
            const el = find(e.target);
            if (!el) { setTip(null); return; }
            timer = window.setTimeout(() => {
                const r = el.getBoundingClientRect();
                const below = r.bottom + 40 < window.innerHeight;
                setTip({ text: el.dataset.tip!, x: r.left + r.width / 2, y: below ? r.bottom + 6 : r.top - 6, below });
            }, 400);
        };
        const hide = () => { window.clearTimeout(timer); setTip(null); };
        document.addEventListener('mouseover', over);
        document.addEventListener('mousedown', hide);
        document.addEventListener('scroll', hide, true);
        document.addEventListener('keydown', hide);
        return () => { window.clearTimeout(timer); document.removeEventListener('mouseover', over); document.removeEventListener('mousedown', hide); document.removeEventListener('scroll', hide, true); document.removeEventListener('keydown', hide); };
    }, []);
    if (!tip) return null;
    return <div className="tf-tooltip" role="tooltip" style={{ left: tip.x, top: tip.y, transform: `translate(-50%, ${tip.below ? '0' : '-100%'})` }}>{tip.text}</div>;
};
