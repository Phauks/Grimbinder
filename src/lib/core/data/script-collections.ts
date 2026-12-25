/**
 * Script collections (Trevor, 2026-12-16): New game chooses a collection, then a script in it,
 * in place of Official or Custom. Starter holds the three editions, and Ultimate Werewolf its
 * roles (Trevor, 2026-12-18: every role, in stages). Community scripts are Workshop collections,
 * which New game lists once they are in the Library (Trevor, 2026-12-24).
 */
import collections from './script-collections.json' with { type: 'json' };
import { MAIN_GAME } from './ruleset/main-game.ts';
import type { OfficialEditionId } from './script.ts';
import { scriptGame } from './script-game.ts';

/** One of the app's own scripts for another game, by its own id. */
export interface CollectionScript {
	id: string;
	json: unknown[];
}

/** In the order the Collection drop-down lists them. */
const ORDER = ['starter', 'ultimate-werewolf'] as const;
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

/**
 * The game a collection's scripts play (New game's Game drop-down, Trevor 2026-12-17): the
 * ruleset its scripts' `_meta` names, or the app's main game when none names one.
 */
export function collectionGame(collection: ScriptCollection): string {
	for (const script of collectionScripts(collection)) {
		const game = scriptGame(script.json);
		if (game) return game;
	}
	return MAIN_GAME.id;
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

/** The bundled scripts that play `game`, as JSON. */
export function bundledScriptsOf(game: string): (readonly unknown[])[] {
	return SCRIPT_COLLECTIONS.flatMap(collectionScripts)
		.map((script) => script.json)
		.filter((json) => scriptGame(json) === game);
}

/** Each game's own characters, as its bundled scripts write them: `game:id` to their JSON. */
const BUNDLED = new Map<string, string>(
	SCRIPT_COLLECTIONS.flatMap(collectionScripts).flatMap((script) => {
		const game = scriptGame(script.json);
		if (!game) return [];
		return script.json.flatMap((e) => {
			if (typeof e !== 'object' || e === null) return [];
			const id = (e as { id?: unknown }).id;
			return typeof id === 'string' && id !== '_meta'
				? [[`${game}:${id}`, canonical(e)] as const]
				: [];
		});
	})
);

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

/**
 * Whether a script's character entry is one of a game's own, bundled characters, written
 * exactly as the game's bundled scripts write it; any change makes it a custom character.
 */
export function isBundledGameCharacter(game: string, entry: Record<string, unknown>): boolean {
	const id = entry.id;
	return typeof id === 'string' && BUNDLED.get(`${game}:${id}`) === canonical(entry);
}
