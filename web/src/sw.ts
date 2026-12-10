// The service worker: a script the browser runs beside the page, between the
// page and the network. It stays installed after the tab is closed, which is
// why the app can open with no internet.
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute, type PrecacheEntry } from "workbox-precaching";
import { NavigationRoute, registerRoute } from "workbox-routing";
import { API_PATHS } from "./pwa/routes";

// `self` is the worker's global object. __WB_MANIFEST is not a real variable:
// the build replaces it with the list of files to cache.
declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: (PrecacheEntry | string)[] };

// Download the build files at install time and answer them from the cache.
precacheAndRoute(self.__WB_MANIFEST);
// Delete caches left by an older Workbox, so they do not fill the phone.
cleanupOutdatedCaches();
// Every page navigation gets index.html, except the API. There is no route for
// /api, so those requests go to the network untouched and are never cached.
registerRoute(new NavigationRoute(createHandlerBoundToURL("index.html"), { denylist: API_PATHS }));

/**
 * A new version waits until the user agrees (see PwaUpdate). This message is
 * that agreement: skip the wait and take over.
 * @param event - a message from a page of this origin.
 */
function handleMessage(event: ExtendableMessageEvent) {
  const data: unknown = event.data;
  if (typeof data !== "object" || data === null || !("type" in data)) return;
  if (data.type === "SKIP_WAITING") void self.skipWaiting();
}

self.addEventListener("message", handleMessage);
