import React, { useEffect, useRef } from 'react';

/**
 * Props for the SearchBar component.
 */
interface SearchBarProps {
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
    className?: string;
}

/**
 * A reusable search bar component.
 * @param props The component props.
 * @returns The rendered SearchBar component.
 */
export const SearchBar: React.FC<SearchBarProps> = ({
    value,
    onChange,
    placeholder = 'Search...',
    className = ''
}) => {
    const inputRef = useRef<HTMLInputElement>(null);

    // "/" focuses the search box unless the user is already typing in a field
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            const t = e.target as HTMLElement;
            if (e.key === '/' && !/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) && !t.isContentEditable) {
                e.preventDefault();
                inputRef.current?.focus();
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, []);

    return (
        <div className={`search-container ${className}`}>
            <input
                ref={inputRef}
                type="text"
                aria-label={placeholder}
                onKeyDown={(e) => { if (e.key === 'Escape') onChange(''); }}
                className="search-input"
                placeholder={placeholder}
                value={value}
                onChange={(e) => onChange(e.target.value)}
            />
            {value && (
                <button
                    className="search-clear-btn"
                    onClick={() => onChange('')}
                    title="Clear search"
                    aria-label="Clear search"
                    type="button"
                >
                    <svg viewBox="0 0 16 16">
                        <path d="M4 4 L12 12" />
                        <path d="M12 4 L4 12" />
                    </svg>
                </button>
            )}
        </div>
    );
};
