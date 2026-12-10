import { useEffect, useState } from "react";
import { useI18n } from "../i18n/context";
import { errorText } from "../ui/classes";
import { scanDateFormat } from "./format";
import type { MeasurementStore } from "./store";
import type { Measurement } from "./types";

const SHOWN = 10;

/**
 * Lists the newest stored scans. To reload after a save, give it a new `key`.
 * @param props - where the scans are stored.
 * @returns the list, or why there is none.
 */
export function RecentScans({ store }: Readonly<{ store: MeasurementStore }>) {
  const { t, language } = useI18n();
  const [scans, setScans] = useState<Measurement[] | "failed">();

  useEffect(() => {
    let ignore = false;
    store.readAll().then(
      (all) => {
        // Oldest first from the store, so take the tail and turn it round.
        if (!ignore) setScans(all.slice(-SHOWN).reverse());
      },
      () => {
        if (!ignore) setScans("failed");
      },
    );
    return () => {
      ignore = true;
    };
  }, [store]);

  if (scans === undefined) return null;
  if (scans === "failed") return <output className={errorText}>{t("inbody.cannotRead")}</output>;
  const format = scanDateFormat(language, true);
  return (
    <div className="mt-4 text-sm">
      <h3 className="font-semibold">{t("inbody.recent")}</h3>
      {scans.length === 0 ? (
        <p className="text-muted">{t("inbody.recentEmpty")}</p>
      ) : (
        <ul>
          {scans.map(({ measuredAt, values }) => (
            <li key={measuredAt}>
              {t("inbody.scan", {
                date: format.format(measuredAt),
                weight: values.weightKg ?? "-",
                fat: values.bodyFatPercent ?? "-",
              })}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
