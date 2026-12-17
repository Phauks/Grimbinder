/**
 * Script collections (Trevor, 2026-12-16): New game chooses a collection, then a script in it,
 * in place of Official or Custom. Starter holds the three editions; the others are community
 * scripts Trevor picked from BotC Scripts, each kept with its BotC Scripts number and version
 * so its source page and author are credited. Never a script by TPI or Steven Medway. Werewolf
 * holds the app's own scripts for that game (Trevor, 2026-12-17: Werewolf as a second game type),
 * and Mafia those for Mafia (Trevor, 2026-12-17: "Let's start with easy games like the secret word games and mafia").
 */
import collections from './script-collections.json' with { type: 'json' };
import type { OfficialEditionId } from './script.ts';

/** A community script, as BotC Scripts publishes it, with its number for its source page. */
interface CommunityScript {
	scriptId: number;
	version: string;
	json: unknown[];
}

/** One of the app's own scripts (another game's, such as Werewolf), by its own id. */
interface OwnScript {
	id: string;
	json: unknown[];
}

export type CollectionScript = CommunityScript | OwnScript;

/** In the order the Collection drop-down lists them. */
const ORDER = [
	'starter',
	'first-games',
	'favourites',
	'teensy',
	'bloodbath',
	'werewolf',
	'mafia'
] as const;
export type ScriptCollectionId = (typeof ORDER)[number];

export type ScriptCollection =
	| { id: 'starter'; editions: readonly OfficialEditionId[] }
	| { id: Exclude<ScriptCollectionId, 'starter'>; scripts: readonly CollectionScript[] };

export const SCRIPT_COLLECTIONS: readonly ScriptCollection[] = (
	collections as ScriptCollection[]
).toSorted((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id));

/** A collection script's id among the others: its BotC Scripts number, or its own id. */
export function collectionScriptKey(script: CollectionScript): string {
	return 'scriptId' in script ? String(script.scriptId) : script.id;
}

/** The collection's scripts that are not editions; none for Starter. */
export function collectionScripts(collection: ScriptCollection): readonly CollectionScript[] {
	return 'scripts' in collection ? collection.scripts : [];
}

/**
 * The game a collection's scripts play (New game's Game drop-down, Trevor 2026-12-17): the
 * ruleset its scripts' `_meta` names, or Blood on the Clocktower when none names one.
 */
export function collectionGame(collection: ScriptCollection): string {
	for (const script of collectionScripts(collection)) {
		for (const entry of script.json) {
			if (typeof entry !== 'object' || entry === null) continue;
			const { id, ruleset } = entry as { id?: unknown; ruleset?: unknown };
			if (id === '_meta' && typeof ruleset === 'string') return ruleset;
		}
	}
	return 'botc';
}
