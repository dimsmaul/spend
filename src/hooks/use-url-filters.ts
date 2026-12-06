import { useSearchParams } from "react-router-dom";

export type FilterValues = Record<string, string | string[]>;

/** Reads the filters from URL params: a list key repeats, a missing key takes its default. */
export function readUrlFilters<T extends FilterValues>(params: URLSearchParams, defaults: T): T {
  const values: FilterValues = {};
  for (const [key, fallback] of Object.entries(defaults)) {
    values[key] = Array.isArray(fallback) ? params.getAll(key) : (params.get(key) ?? fallback);
  }
  return values as T;
}

/** Writes the filters over `base`: values equal to their default are left out, other params are kept. */
export function writeUrlFilters<T extends FilterValues>(base: URLSearchParams, values: T, defaults: T) {
  const params = new URLSearchParams(base);
  for (const [key, fallback] of Object.entries(defaults)) {
    params.delete(key);
    const value = values[key];
    if (Array.isArray(value)) value.forEach((v) => params.append(key, v));
    else if (value !== fallback && value !== "") params.set(key, value);
  }
  return params;
}

/** How many filters differ from their defaults. */
export const countActive = <T extends FilterValues>(values: T, defaults: T) =>
  Object.keys(defaults).filter((key) => String(values[key]) !== String(defaults[key])).length;

/**
 * A list page's filters, kept in the URL so a reload or a shared link keeps them.
 * `key` changes with every filter change: pass it to pagination so the list goes back to page 1.
 */
export function useUrlFilters<T extends FilterValues>(defaults: T) {
  const [params, setParams] = useSearchParams();
  const values = readUrlFilters(params, defaults);
  const write = (next: T) => setParams((prev) => writeUrlFilters(prev, next, defaults), { replace: true });
  return {
    values,
    set: (patch: Partial<T>) => write({ ...values, ...patch }),
    clear: () => write(defaults),
    active: countActive(values, defaults),
    key: JSON.stringify(values),
  };
}

/** Case-insensitive: does any of the texts contain the query? An empty query matches everything. */
export const matchesQuery = (q: string, ...texts: (string | null | undefined)[]) => {
  const needle = q.trim().toLowerCase();
  return !needle || texts.some((text) => text?.toLowerCase().includes(needle));
};
