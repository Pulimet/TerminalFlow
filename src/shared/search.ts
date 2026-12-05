export interface Searchable {
    title: string;
    /** Extra text matched by substring (description, command text, ...). */
    text: string;
    tags?: string[];
}

/** True when every character of `needle` appears in `hay` in order. */
export function fuzzyMatch(needle: string, hay: string): boolean {
    let i = 0;
    for (const ch of hay) if (ch === needle[i] && ++i === needle.length) return true;
    return needle.length === 0;
}

/**
 * Matches an item against a query. Words starting with `#` must match a tag prefix;
 * other words must fuzzy-match the title or appear in the text.
 */
export function matchesQuery(item: Searchable, query: string): boolean {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    const title = item.title.toLowerCase(), text = item.text.toLowerCase();
    const tags = (item.tags || []).map(t => t.toLowerCase());
    return words.every(w => {
        if (w.startsWith('#')) return w.length === 1 || tags.some(t => t.startsWith(w.slice(1)));
        return title.includes(w) || text.includes(w) || tags.includes(w) || fuzzyMatch(w, title);
    });
}

/** Normalizes a comma or space separated tag list. */
export function parseTags(input: string): string[] {
    return Array.from(new Set(input.split(/[\s,]+/).map(t => t.replace(/^#/, '').trim()).filter(Boolean)));
}
