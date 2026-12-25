/**
 * Script collections (Trevor, 2026-12-16): New game chooses a collection, then a script in it,
 * in place of Official or Custom. Starter holds the three editions; the others are community
 * scripts Trevor picked from BotC Scripts, each kept with its BotC Scripts number and version
 * so its source page and author are credited. Never a script by TPI or Steven Medway. Another
 * game brings its own scripts in its Workshop file.
 */
import collections from './script-collections.json' with { type: 'json' };
import type { OfficialEditionId } from './script.ts';

/** A community script, as BotC Scripts publishes it, with its number for its source page. */
export interface CollectionScript {
	scriptId: number;
	version: string;
	json: unknown[];
}

/** In the order the Collection drop-down lists them. */
const ORDER = ['starter', 'first-games', 'favourites', 'teensy', 'bloodbath'] as const;
export type ScriptCollectionId = (typeof ORDER)[number];

export type ScriptCollection =
	| { id: 'starter'; editions: readonly OfficialEditionId[] }
	| { id: Exclude<ScriptCollectionId, 'starter'>; scripts: readonly CollectionScript[] };

export const SCRIPT_COLLECTIONS: readonly ScriptCollection[] = (
	collections as ScriptCollection[]
).toSorted((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id));

/** A collection script's id among the others: its BotC Scripts number. */
export function collectionScriptKey(script: CollectionScript): string {
	return String(script.scriptId);
}

/** The collection's scripts that are not editions; none for Starter. */
export function collectionScripts(collection: ScriptCollection): readonly CollectionScript[] {
	return 'scripts' in collection ? collection.scripts : [];
}

/** Keys sorted at every level, so two copies of the same JSON compare equal as text. */
export function canonical(value: unknown): string {
	if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
	if (typeof value === 'object' && value !== null)
		return `{${Object.keys(value)
			.toSorted()
			.map((k) => `${JSON.stringify(k)}:${canonical((value as Record<string, unknown>)[k])}`)
			.join(',')}}`;
	return JSON.stringify(value);
}

/** The logos and backgrounds the bundled scripts show. */
const BUNDLED_PICTURES = new Set<string>(
	SCRIPT_COLLECTIONS.flatMap(collectionScripts).flatMap((script) =>
		script.json.flatMap((e) => {
			if (typeof e !== 'object' || e === null || (e as { id?: unknown }).id !== '_meta') return [];
			const { logo, background } = e as { logo?: unknown; background?: unknown };
			return [logo, background].flat().filter((p): p is string => typeof p === 'string');
		})
	)
);

/** Whether a picture is a bundled script's logo or background, which every phone carries. */
export function isBundledPicture(picture: string): boolean {
	return BUNDLED_PICTURES.has(picture);
}
