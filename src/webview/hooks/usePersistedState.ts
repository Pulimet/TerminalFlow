import { useCallback, useEffect, useState } from 'react';
import { readPersisted, writePersisted } from '../vscodeApi';

/** useState whose value is stored in the VS Code webview state so it survives view reloads. */
export function usePersistedState<T>(key: string, initial: T): [T, (value: T | ((prev: T) => T)) => void] {
    const [value, setValue] = useState<T>(() => readPersisted(key, initial));
    useEffect(() => { writePersisted(key, value); }, [key, value]);
    const set = useCallback((next: T | ((prev: T) => T)) => setValue(next), []);
    return [value, set];
}
