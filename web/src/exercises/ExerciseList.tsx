import { useI18n } from "../i18n/context";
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
  const { t } = useI18n();
  if (items.length === 0) return <p className="mt-3 text-muted">{t("list.empty")}</p>;
  return (
    <ul className="mt-3 divide-y divide-line">
      {items.map((e) => (
        <li key={e.id} className="py-3 wrap-anywhere">
          {e.name}
        </li>
      ))}
    </ul>
  );
}
