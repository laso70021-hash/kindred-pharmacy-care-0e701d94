import { useEffect, useState } from "react";

/** Selection survives pagination, but never follows a different branch or filter. */
export function useProductSelection<T extends { id: string }>(products: T[], scope: string) {
  const [state, setState] = useState<{ scope: string; ids: Set<string> }>(() => ({
    scope,
    ids: new Set(),
  }));
  useEffect(() => {
    setState((previous) => (previous.scope === scope ? previous : { scope, ids: new Set() }));
  }, [scope]);
  const available = new Map(products.map((p) => [p.id, p]));
  const ids = new Set(
    state.scope === scope ? [...state.ids].filter((id) => available.has(id)) : [],
  );
  const selected = [...ids].map((id) => available.get(id)!);
  const clear = () => setState({ scope, ids: new Set() });
  const toggleMany = (values: string[]) =>
    setState((previous) => {
      const next = new Set(
        previous.scope === scope ? [...previous.ids].filter((id) => available.has(id)) : [],
      );
      const valid = [...new Set(values)].filter((id) => available.has(id));
      const remove = valid.length > 0 && valid.every((id) => next.has(id));
      valid.forEach((id) => (remove ? next.delete(id) : next.add(id)));
      return { scope, ids: next };
    });
  return {
    ids,
    selected,
    clear,
    toggle: (id: string) => toggleMany([id]),
    toggleMany,
    selectAll: () => setState({ scope, ids: new Set(available.keys()) }),
    total: available.size,
  };
}
