import { useRegisterSW } from "virtual:pwa-register/react";
import { UpdatePrompt } from "./UpdatePrompt";

/**
 * Registers the service worker and shows the banner when a new one is waiting.
 * `virtual:pwa-register/react` is a module the build plugin generates, so this
 * wrapper has no logic of its own and no test imports it.
 * @returns the banner, or nothing.
 */
export function PwaUpdate() {
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW();
  if (!needRefresh) return null;
  return <UpdatePrompt onReload={() => void updateServiceWorker()} />;
}
