import type { Exercise } from "./types";

interface Props {
  items: readonly Exercise[];
}

/**
 * Read-only list. `key` lets React match items between renders; use a stable
 * ID, never the array index.
 * @param props - see Props.
 * @returns a list, or a short note when it is empty.
 */
export function ExerciseList({ items }: Readonly<Props>) {
  if (items.length === 0) return <p>No exercises in this group yet.</p>;
  return (
    <ul>
      {items.map((e) => (
        <li key={e.id}>{e.name}</li>
      ))}
    </ul>
  );
}
