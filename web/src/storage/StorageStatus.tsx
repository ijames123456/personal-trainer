import { useEffect, useState } from "react";
import { useI18n } from "../i18n/context";
import type { MessageKey } from "../i18n/messages";
import { readPersistence, type Persistence } from "./persist";

const STATE_KEYS: Readonly<Record<Persistence, MessageKey>> = {
  persisted: "storage.persisted",
  not_persisted: "storage.notPersisted",
  unknown: "storage.unknown",
};

/**
 * Says whether the browser may delete the data kept on this device. It reads
 * the state when it appears, so it belongs in a panel that is opened on demand.
 * @returns one line of text; nothing until the browser has answered.
 */
export function StorageStatus() {
  const { t } = useI18n();
  const [state, setState] = useState<Persistence>();

  useEffect(() => {
    // `current` stops a late answer from reaching a component that is gone.
    let current = true;
    void readPersistence(navigator.storage).then((answer) => {
      if (current) setState(answer);
    });
    return () => {
      current = false;
    };
  }, []);

  if (state === undefined) return null;
  return <p className="text-sm text-muted">{t(STATE_KEYS[state])}</p>;
}
