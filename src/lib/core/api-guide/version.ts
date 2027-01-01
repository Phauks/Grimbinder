/**
 * The API's version (Trevor, 2026-12-26: "Make sure it is linked to an API version"), which is
 * part of every call's address. Version 1 isn't final yet ("Maintain as version 1, since we
 * aren't really public yet"): until Trevor says it is, a call may change without a new version,
 * and the page says so. After that a version only gains things, and anything that would stop a
 * working script is a new version at an address of its own. `v1.txt` holds what version 1 has, and
 * `api-guide.test.ts` fails when a line of it changes, so that none does by accident.
 */
export const API_VERSION = 1;
export const API_BASE = `/api/v${API_VERSION}`;

/** The whole guide as plain text, for AI agents and scripts: the app's pages are empty to them. */
export const API_GUIDE_TEXT = '/developer-api/guide.txt';

/** The versioned address of one of the app's own (`/api/open-games` to `/api/v1/open-games`). */
export const versioned = (path: string): string => path.replace(/^\/api(?=\/)/, API_BASE);
