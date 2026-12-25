/**
 * A script turned into the same script of another game, by a converter's pairs
 * (`converter-file.ts`). Each paired character becomes its partner. A character of the script's
 * own (homebrew) has no partner and stays as it is, since the script itself says what it does.
 * One that is only a name, with no partner, can't be played in the other game: it is left out,
 * and the result says so, so nothing goes missing quietly.
 */
import { normaliseCharacterId } from '#lib/core/data/parse.ts';
import { NIGHT_MARKERS } from '#lib/core/data/types.ts';
import { isObject, type Json } from '#lib/core/data/validate.ts';
import { freeId, gameScriptJson } from '#lib/core/modes/game-contents.ts';
import { typeInGame } from '#lib/core/modes/game-copy.ts';
import type { GameFile } from '#lib/core/modes/types.ts';
import type { TypeRule } from '#lib/core/data/ruleset/types.ts';
import type { ConverterFile } from './converter-file.ts';

export interface ConvertedScript {
	/** The new script in TPI's format, carrying the game it is for. */
	json: unknown[];
	/** Each character that changed: its id before and after. */
	changed: { from: string; to: string }[];
	/** The script's own characters, which stay: their names. */
	kept: string[];
	/** Those left out, with no partner in the other game: their names, or ids. */
	leftOut: string[];
}

/** The night orders a script's `_meta` may set, which name characters by id. */
const ORDERS = ['firstNight', 'otherNight'] as const;
const MARKERS: readonly string[] = NIGHT_MARKERS;
/** What a script says of its own game, which the new game replaces. */
const OLD_GAME = ['id', 'game', 'ruleset'];

const idOf = (entry: unknown): string | undefined => {
	const id = isObject(entry) ? entry.id : entry;
	return typeof id === 'string' ? normaliseCharacterId(id) : undefined;
};
const isMeta = (entry: unknown): entry is Json => isObject(entry) && entry.id === '_meta';
/** Whether an entry says what its character does, rather than only naming it. */
const isWhole = (entry: unknown): entry is Json =>
	isObject(entry) && typeof entry.team === 'string' && typeof entry.ability === 'string';

/** One direction of a converter: the games, by id and name, and each character's partner. */
export interface ConverterWay {
	back: boolean;
	from: { id?: string; name: string };
	to: { id?: string; name: string };
	pairs: Readonly<Record<string, string>>;
}

/** From the converter's first game to its second. */
export const wayThere = (c: ConverterFile): ConverterWay => ({
	back: false,
	from: { id: c.fromId, name: c.from },
	to: c.to,
	pairs: c.pairs
});

/** And back. Two characters with one partner: it becomes the first of them again. */
export const wayBack = (c: ConverterFile): ConverterWay => {
	const pairs: Record<string, string> = {};
	for (const [from, to] of Object.entries(c.pairs)) pairs[to] ??= from;
	return { back: true, from: c.to, to: { id: c.fromId, name: c.from }, pairs };
};

const known = ({ pairs }: ConverterWay, json: readonly unknown[]): number =>
	json.filter((entry) => Object.hasOwn(pairs, idOf(entry) ?? '')).length;

/** The way that suits the script, the one that knows more of its characters; none knows any. */
export function wayFor(c: ConverterFile, json: readonly unknown[]): ConverterWay | undefined {
	const [there, back] = [wayThere(c), wayBack(c)];
	const [a, b] = [known(there, json), known(back, json)];
	return a + b === 0 ? undefined : b > a ? back : there;
}

/** Whether the converter knows any character on the script. */
export const converts = (converter: ConverterFile, json: readonly unknown[]): boolean =>
	wayFor(converter, json) !== undefined;

/** The game a script is converted to: what goes in a script for each character, and its types. */
export interface TargetGame {
	name: string;
	meta: Json;
	entries: ReadonlyMap<string, unknown>;
	types: readonly TypeRule[];
}

/** A Library game, whose characters go in the script whole. */
export const targetOfFile = (game: GameFile): TargetGame => ({
	name: game.name,
	meta: gameScriptJson(game, { id: 'converted', name: '', characters: [] })[0] as Json,
	entries: new Map((game.characters ?? []).map((c) => [c.id as string, c])),
	types: game.game.types
});

/** `json` as a script of `game`, the game the converter names. */
export function convertScript(
	json: readonly unknown[],
	{ pairs }: Pick<ConverterWay, 'pairs'>,
	game: TargetGame
): ConvertedScript {
	const partner = (id: string | undefined) =>
		id !== undefined && Object.hasOwn(pairs, id) ? pairs[id] : undefined;
	const own = game.entries;
	const result: Omit<ConvertedScript, 'json'> = { changed: [], kept: [], leftOut: [] };
	const entries = new Map<string, unknown>();
	/** A kept character's id, which one of the game's own may already have. */
	const renamed = new Map<string, string>();

	for (const entry of json) {
		const id = idOf(entry);
		if (id === undefined || isMeta(entry)) continue;
		const to = partner(id);
		const becomes = to === undefined ? undefined : own.get(to);
		if (to !== undefined && becomes) {
			if (entries.has(to)) continue;
			entries.set(to, becomes);
			result.changed.push({ from: id, to });
		} else if (isWhole(entry)) {
			const free = own.has(id) ? freeId(id, own.keys()) : id;
			renamed.set(id, free);
			const team = typeInGame(entry.team as string, undefined, game.types);
			entries.set(free, { ...entry, id: free, team });
			result.kept.push(typeof entry.name === 'string' ? entry.name : id);
		} else {
			const name = isObject(entry) ? entry.name : undefined;
			result.leftOut.push(typeof name === 'string' ? name : id);
		}
	}

	const after = (id: unknown) =>
		typeof id === 'string' ? (partner(normaliseCharacterId(id)) ?? renamed.get(id) ?? id) : id;
	const before = json.find(isMeta) ?? {};
	const said = Object.fromEntries(
		Object.entries(before).filter(([key]) => !OLD_GAME.includes(key))
	);
	for (const night of ORDERS) {
		if (!Array.isArray(said[night])) continue;
		const steps = said[night].map(after);
		said[night] = steps.filter(
			(id) => typeof id === 'string' && (entries.has(id) || MARKERS.includes(id))
		);
	}
	// A kept character's Interaction Overrides name the characters the script now has.
	const paired = (entry: unknown): unknown =>
		isObject(entry) && Array.isArray(entry.jinxes) && !own.has(entry.id as string)
			? {
					...entry,
					jinxes: entry.jinxes.map((j) => (isObject(j) ? { ...j, id: after(j.id) } : j))
				}
			: entry;
	// The game's name beside its own, which tells the two apart in a list.
	const name = [said.name, said.name ? `(${game.name})` : game.name].filter(Boolean).join(' ');
	return {
		...result,
		json: [{ ...game.meta, ...said, name }, ...[...entries.values()].map(paired)]
	};
}
