/**
 * Navigations that must never be answered with the cached app shell: anything
 * under /api belongs to the Go server. Without this, opening /api/... offline
 * would show index.html and look like a successful answer.
 */
export const API_PATHS: RegExp[] = [/^\/api(?:[/?]|$)/];
