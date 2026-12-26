/**
 * The API's version (Trevor, 2026-12-26: "Make sure it is linked to an API version"), which is
 * part of every call's address. A version only gains things: a new call, a new field, a new
 * value. Anything that would stop a working script (a field renamed, removed or newly required,
 * a call that moves or needs more) is a new version at an address of its own, beside this one.
 * `v1.txt` holds what version 1 promises, and `api-guide.test.ts` fails when a line of it changes.
 */
export const API_VERSION = 1;
export const API_BASE = `/api/v${API_VERSION}`;

/** The versioned address of one of the app's own (`/api/open-games` to `/api/v1/open-games`). */
export const versioned = (path: string): string => path.replace(/^\/api(?=\/)/, API_BASE);
