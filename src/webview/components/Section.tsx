import React from 'react';
import { Icon } from './ui';

/** Lightweight collapsible section used for Pinned and Detected groups. */
export const Section: React.FC<{ icon: string; title: string; count: number; expanded: boolean; onToggle: () => void; actions?: React.ReactNode; children: React.ReactNode }> = ({ icon, title, count, expanded, onToggle, actions, children }) => (
    <section className="tf-group tf-group--special">
        <div className="tf-cat">
            <button type="button" className="tf-cat__toggle" aria-expanded={expanded} onClick={onToggle}>
                <Icon name={expanded ? 'chevron-down' : 'chevron-right'} />
                <Icon name={icon} className="tf-cat__icon" />
                <span className="tf-cat__title">{title}</span>
                <span className="tf-cat__count">{count}</span>
            </button>
            {actions && <div className="tf-cat__actions tf-cat__actions--always">{actions}</div>}
        </div>
        {expanded && <div className="tf-group__items">{children}</div>}
    </section>
);
