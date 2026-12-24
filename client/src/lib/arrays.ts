// Returns a copy of the list with the item at `index` moved by `delta` places (-1 is
// one earlier, +1 one later). Out of range returns the list unchanged. Used by the
// editor's arrow buttons, since order is only array order.
export function moveItem<T>(list: readonly T[], index: number, delta: number): T[] {
  const target = index + delta;
  if (target < 0 || target >= list.length) return [...list];
  const copy = [...list];
  const [item] = copy.splice(index, 1);
  copy.splice(target, 0, item);
  return copy;
}
