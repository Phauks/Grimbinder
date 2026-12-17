/**
 * Script collections (Trevor, 2026-12-16): New game chooses a collection, then a script in it,
 * in place of Official or Custom. Starter holds the three editions; the others are community
 * scripts Trevor picked from BotC Scripts, each kept with its BotC Scripts number and version
 * so its source page and author are credited. Never a script by TPI or Steven Medway.
 */
import collections from './script-collections.json' with { type: 'json' };
import type { OfficialEditionId } from './script.ts';

export interface CollectionScript {
	/** The script's BotC Scripts number, for its source page. */
	scriptId: number;
	version: string;
	/** The script as BotC Scripts publishes it. */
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

/** The collection's scripts that are not editions; none for Starter. */
export function collectionScripts(collection: ScriptCollection): readonly CollectionScript[] {
	return 'scripts' in collection ? collection.scripts : [];
}
