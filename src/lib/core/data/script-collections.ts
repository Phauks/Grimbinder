/**
 * Script collections (Trevor, 2026-12-16): New game chooses a collection, then a script in it,
 * in place of Official or Custom. Starter holds the three editions; the others are community
 * scripts Trevor picked from BotC Scripts, each kept with its BotC Scripts number and version
 * so its source page and author are credited. Never a script by TPI or Steven Medway. Werewolf
 * holds the app's own scripts for that game (Trevor, 2026-12-17: Werewolf as a second game type),
 * Ultimate Werewolf its roles (Trevor, 2026-12-18: every role, in stages), and Mafia those for Mafia (Trevor, 2026-12-17: "Let's start with easy games like the secret word games and mafia").
 */
import collections from './script-collections.json' with { type: 'json' };
import { MAIN_GAME } from './ruleset/main-game.ts';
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
	'ultimate-werewolf',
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
 * ruleset its scripts' `_meta` names, or the app's main game when none names one.
 */
export function collectionGame(collection: ScriptCollection): string {
	for (const script of collectionScripts(collection)) {
		for (const entry of script.json) {
			if (typeof entry !== 'object' || entry === null) continue;
			const { id, ruleset } = entry as { id?: unknown; ruleset?: unknown };
			if (id === '_meta' && typeof ruleset === 'string') return ruleset;
		}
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

/** The game a bundled script plays (its `_meta.ruleset`), if it names one. */
function scriptGame(json: readonly unknown[]): string | undefined {
	const meta = json.find(
		(e): e is { id: string; ruleset: string } =>
			typeof e === 'object' && e !== null && (e as { id?: unknown }).id === '_meta'
	);
	return typeof meta?.ruleset === 'string' ? meta.ruleset : undefined;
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
