import type { Catalog } from '#lib/i18n/catalog.ts';

/**
 * The English wording this visit has so far. In the built app each module brings the messages it
 * names (`wording-by-module.ts` at the root), so a screen downloads only its own words; in dev and
 * tests all of it is here from the start (`english-at-start.ts`).
 */
export const english: Record<string, Catalog[string]> = {};

/** Whether every message is here, so a key that isn't in `english` is no message at all. */
let complete = false;
export const hasAllEnglish = (): boolean => complete;

export function addEnglish(messages: Catalog): void {
	Object.assign(english, messages);
}

export function addAllEnglish(messages: Catalog): void {
	addEnglish(messages);
	complete = true;
}
