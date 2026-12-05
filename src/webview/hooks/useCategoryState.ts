import { useEffect } from 'react';
import { usePersistedState } from './usePersistedState';

/**
 * Custom hook for managing the expanded/collapsed state of categories.
 * @param categories The list of category names.
 * @param storageKey The key used for webview state persistence.
 * @returns An object containing the state and toggle functions.
 */
export const useCategoryState = (categories: string[], storageKey: string) => {
    const [expandedCategories, setExpandedCategories] = usePersistedState<Record<string, boolean>>(storageKey, {});

    useEffect(() => {
        setExpandedCategories(prev => {
            const updated = { ...prev };
            categories.forEach(cat => {
                if (updated[cat] === undefined) updated[cat] = true;
            });
            return updated;
        });
    }, [categories.join(',')]); // Depend on the stringified categories to avoid ref issues

    const toggleCategory = (category: string) => {
        setExpandedCategories(prev => {
            const next = { ...prev, [category]: !prev[category] };
            return next;
        });
    };

    const expandAll = () => {
        const next = categories.reduce((acc, cat) => ({ ...acc, [cat]: true }), {});
        setExpandedCategories(next);
    };

    const collapseAll = () => {
        const next = categories.reduce((acc, cat) => ({ ...acc, [cat]: false }), {});
        setExpandedCategories(next);
    };

    return {
        expandedCategories,
        toggleCategory,
        expandAll,
        collapseAll
    };
};
