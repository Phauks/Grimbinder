/**
 * What a game of one's own holds besides its rules (Trevor, 2026-12-18: "Need to be able to load
 * in characters into a game as well, and other scripts... Designating what info tokens could be
 * in play, what are bundled scripts"): its characters, the scripts it comes with, and its info
 * token cards. All three are in the game's own file (`GameFile`), so a game shared as one file
 * plays as it was made.
 *
 * - `characters`: each written as a script writes one of its own (TPI's `script-schema.json`,
 *   with the app's `rules`), its `team` one of the game's character types.
 * - `scripts`: a name and the ids of the game's characters on it.
 * - `infoTokens`: cards as an info token set holds them (`info-token-cards.ts`).
 *
 * Its game modes and special rules are in the file too, read by `held-files.ts`.
 */
import { cardFile, readCards, type SetCard } from '#lib/core/data/info-token-cards.ts';
import { GAME_CARD } from '#lib/core/data/info-tokens.ts';
import { parseCharacter } from '#lib/core/data/parse.ts';
import type { Character, CharacterId, CharacterType } from '#lib/core/data/types.ts';
import { describe, isObject, Issues, type Json } from '#lib/core/data/validate.ts';
import { fieldsFromEntry, previewCharacter } from '#lib/core/rules/character-builder.ts';
import { gameFileRuleset } from './games.ts';
import type { GameFile } from './types.ts';

/** One of the game's scripts: some of its characters, under a name. */
export interface GameScript {
	/** Lower-case letters, digits and hyphens, its own within the game. */
	id: string;
	name: string;
	author?: string;
	characters: CharacterId[];
}

/** The fields of a game file that hold its contents; each is left out when empty. */
export interface GameContents {
	characters?: Json[];
	scripts?: GameScript[];
	/** As the file holds them (`cardFile`). */
	infoTokens?: Json[];
}

/** The contents' fields, in the order the Game designer shows them. */
export const CONTENT_FIELDS = ['characters', 'scripts', 'infoTokens', 'modesAndRules'] as const;
export type ContentField = (typeof CONTENT_FIELDS)[number];

const SCRIPT_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

type Add = (path: string, message: string) => void;

function listOf(value: unknown, path: string, add: Add): unknown[] | undefined {
	if (value === undefined) return undefined;
	if (Array.isArray(value)) return value;
	add(path, `expected a list, got ${describe(value)}`);
	return undefined;
}

/** The type ids a game's `types` part names, whatever else is wrong with it. */
export function typeIdsOf(types: unknown): string[] {
	if (!Array.isArray(types)) return [];
	return types.flatMap((t) => (isObject(t) && typeof t.id === 'string' ? [t.id] : []));
}

/**
 * Reads what a game file holds, adding each problem under its path. `types`: the ids of the
 * game's character types. Fields with nothing in them are left out.
 */
export function readGameContents(
	value: Record<string, unknown>,
	types: readonly CharacterType[],
	add: Add
): GameContents {
	const contents: GameContents = {};
	const read = new Issues();

	const ids = new Set<string>();
	const characters = listOf(value.characters, 'characters', add);
	characters?.forEach((raw, i) => {
		const path = `characters[${i}]`;
		parseCharacter(raw, path, read, { strict: false, scriptFields: true, types: [...types] });
		if (!isObject(raw) || typeof raw.id !== 'string') return;
		if (ids.has(raw.id)) read.add(`${path}.id`, `names ${raw.id} twice`);
		ids.add(raw.id);
	});
	if (characters?.length) contents.characters = characters as Json[];

	const scriptIds = new Set<string>();
	const scripts = listOf(value.scripts, 'scripts', add);
	scripts?.forEach((raw, i) => {
		const path = `scripts[${i}]`;
		if (!isObject(raw)) return read.add(path, `expected object, got ${describe(raw)}`);
		if (typeof raw.id !== 'string' || !SCRIPT_ID.test(raw.id))
			read.add(`${path}.id`, 'must be lower-case letters, digits and hyphens');
		else if (scriptIds.has(raw.id)) read.add(`${path}.id`, `names ${raw.id} twice`);
		else scriptIds.add(raw.id);
		if (typeof raw.name !== 'string' || !raw.name.trim())
			read.add(`${path}.name`, 'must be a name');
		if (raw.author !== undefined && typeof raw.author !== 'string')
			read.add(`${path}.author`, 'must be text');
		if (!Array.isArray(raw.characters) || raw.characters.length === 0)
			return read.add(`${path}.characters`, 'must list at least one of the game’s characters');
		const listed = new Set<unknown>();
		raw.characters.forEach((id, at) => {
			const here = `${path}.characters[${at}]`;
			if (typeof id !== 'string' || !ids.has(id))
				read.add(here, `${String(id)} is not one of the game’s characters`);
			else if (listed.has(id)) read.add(here, `names ${id} twice`);
			listed.add(id);
		});
	});
	if (scripts?.length) contents.scripts = scripts as unknown as GameScript[];

	const cards = readCards(value.infoTokens, 'infoTokens', read);
	if (cards.length) contents.infoTokens = cards.map(cardFile);
	characters?.forEach((raw, i) => {
		if (!isObject(raw) || !isObject(raw.rules)) return;
		for (const [at, name] of cardsNamed(raw.rules))
			if (!cards.some((c) => GAME_CARD + c.id === name))
				read.add(`characters[${i}].rules.${at}.${name}`, 'not one of the game’s info tokens');
	});

	for (const issue of read.list) {
		const at = issue.indexOf(': ');
		add(issue.slice(0, at), issue.slice(at + 2));
	}
	return contents;
}

/** The game's own cards a rules block names (`game:<id>`), each with the path of its rule. */
function cardsNamed(rules: Record<string, unknown>): [path: string, name: string][] {
	const own = isObject(rules.infoTokenCharacters) ? Object.keys(rules.infoTokenCharacters) : [];
	const here = own.flatMap((name): [string, string][] =>
		name.startsWith(GAME_CARD) ? [['infoTokenCharacters', name]] : []
	);
	if (!isObject(rules.optionalRule)) return here;
	const optional = cardsNamed(rules.optionalRule);
	return [...here, ...optional.map(([at, name]): [string, string] => [`optionalRule.${at}`, name])];
}

/** A character of the game's as the app shows it, even while its entry is being written. */
export function contentCharacter(entry: Json): Character {
	return previewCharacter(fieldsFromEntry(entry));
}

/** The game's info token cards, as the app reads them. */
export function gameCards(file: { infoTokens?: unknown }): SetCard[] {
	return readCards(file.infoTokens, 'infoTokens', new Issues());
}

/**
 * The scripts a game offers on New game: its own, or, while it has characters and no script, one
 * under the game's name with all of them.
 */
export function gameScripts(file: Pick<GameFile, 'name' | 'characters' | 'scripts'>): GameScript[] {
	if (file.scripts?.length) return file.scripts;
	const characters = (file.characters ?? []).flatMap((c) =>
		typeof c.id === 'string' ? [c.id as CharacterId] : []
	);
	return characters.length ? [{ id: 'all', name: file.name, characters }] : [];
}

/**
 * One of a game's scripts in TPI's format, carrying the whole game (`_meta.game`), so it loads,
 * plays and is shared like any other script.
 */
export function gameScriptJson(file: GameFile, script: GameScript): unknown[] {
	const entries = new Map((file.characters ?? []).map((c) => [c.id, c]));
	return [
		{
			id: '_meta',
			name: script.name,
			...(script.author ? { author: script.author } : {}),
			game: gameFileRuleset(file)
		},
		...script.characters.flatMap((id) => entries.get(id) ?? [])
	];
}

/** The scripts without a character the game no longer holds; one left empty goes too. */
export function scriptsWithout(scripts: readonly GameScript[], id: CharacterId): GameScript[] {
	return scripts
		.map((s) => ({ ...s, characters: s.characters.filter((c) => c !== id) }))
		.filter((s) => s.characters.length > 0);
}

/** An id for something named `name` that none of `taken` has: `the-long-night`, then `-2`. */
export function freeId(name: string, taken: Iterable<string>): string {
	const used = new Set(taken);
	const base =
		name
			.normalize('NFKD')
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, '-')
			.replace(/^-+|-+$/g, '')
			.slice(0, 50)
			.replace(/-+$/, '') || 'item';
	let id = base;
	for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
	return id;
}
