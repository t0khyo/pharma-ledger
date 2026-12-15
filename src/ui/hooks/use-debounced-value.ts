import { useEffect, useState } from "react";

/**
 * Returns `value` after it has stayed unchanged for `delay` milliseconds.
 * Useful for search inputs that trigger expensive queries on every keystroke.
 */
export function useDebouncedValue<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);

  return debounced;
}
