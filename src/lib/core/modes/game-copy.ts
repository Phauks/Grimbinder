/**
 * Copying characters into a game of one's own (`game-contents.ts`) from a game the app plays, a
 * script, a saved character or a file (Trevor, 2026-12-18: "load in characters into a game"). Each
 * is written out whole, with its rules, so the game no longer depends on where it came from.
 */
import { gameCharacterEntries } from '#lib/core/data/game-characters.ts';
import { GAME_CARD } from '#lib/core/data/info-tokens.ts';
import type { GameData } from '#lib/core/data/game-data.ts';
import { normaliseCharacterId } from '#lib/core/data/parse.ts';
import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
import type { TypeRole } from '#lib/core/data/ruleset/parts/types.ts';
import type { Ruleset, TypeRule } from '#lib/core/data/ruleset/types.ts';
import { withReadableRules } from '#lib/core/data/script-jinx-rules.ts';
import { homebrewJson, loadScript } from '#lib/core/data/script.ts';
import type { Character, CharacterId, CharacterType } from '#lib/core/data/types.ts';
import { isObject, type Json } from '#lib/core/data/validate.ts';
import { gameScriptJson } from './game-contents.ts';
import { parseGame } from './validate.ts';

/** A character that can be copied into a game. */
export interface SourceCharacter {
	character: Character;
	/** The side its own game starts it on; none when its host chooses. */
	alignment?: string;
	/** How its type comes into its own game: dealt, joins, or a rule beside it. */
	role: TypeRole;
	/** Its entry as a script writes it, its rules as they were written. */
	entry: Json;
}

/** The characters a file or game offers, with its name when it is a script. */
export interface CharacterSource {
	name?: string;
	author?: string;
	characters: SourceCharacter[];
}

/**
 * The characters in a script, a character collection, a list of characters or one character, as
 * the script loader reads them, or in a game's own file. `own`: the game they are for, whose types
 * a file that names no game may use. Undefined when nothing in it can be read.
 */
export function readSource(
	json: unknown,
	data: GameData,
	own?: Ruleset
): CharacterSource | undefined {
	if (isObject(json) && json.kind === 'game') {
		const parsed = parseGame(json);
		if (!parsed.ok) return undefined;
		const { id, name, characters = [] } = parsed.game;
		const ids = characters.flatMap((c) => (typeof c.id === 'string' ? [c.id as CharacterId] : []));
		return readScript(gameScriptJson(parsed.game, { id, name, characters: ids }), data);
	}
	const read = readScript(json, data);
	if (read?.characters.length) return read;
	if (!own) return undefined;
	const inside = isObject(json) && Array.isArray(json.characters) ? json.characters : json;
	const list: unknown[] = Array.isArray(inside) ? inside : [inside];
	const meta = list.find((e): e is Json => isObject(e) && e.id === '_meta');
	const again = readScript(
		[{ name: '', ...meta, id: '_meta', game: own }, ...list.filter((e) => e !== meta)],
		data
	);
	return again?.characters.length ? again : undefined;
}

function readScript(json: unknown, data: GameData): CharacterSource | undefined {
	const single = isObject(json) && (json.team !== undefined || json.ability !== undefined);
	const list = single ? [json] : isObject(json) ? json.characters : json;
	const { script } = loadScript(single ? list : json, data);
	if (!script) return undefined;
	const raws = new Map<string, Json>();
	for (const raw of Array.isArray(list) ? list : []) {
		if (!isObject(raw)) continue;
		const named = typeof raw.id === 'string' ? raw.id : raw.name;
		if (typeof named === 'string') raws.set(normaliseCharacterId(named), raw);
	}
	const { types } = rulesetOf(script);
	const own = new Set(script.homebrew);
	return {
		...(script.name ? { name: script.name } : {}),
		...(script.meta.author ? { author: script.meta.author } : {}),
		characters: script.characters.map((character) => {
			const raw = own.has(character.id) ? raws.get(character.id) : undefined;
			const type = types.find((t) => t.id === character.type);
			return {
				character,
				...(type?.alignment ? { alignment: type.alignment } : {}),
				role: type?.role ?? 'dealt',
				entry: writtenEntry(character, raw)
			};
		})
	};
}

/**
 * A character's entry with its rules as written, not as read: a rule given by a name
 * (`evil-dead`) stays that name, which is what reads back.
 */
function writtenEntry(character: Character, raw: Json | undefined): Json {
	const entry: Json = { ...homebrewJson(character) };
	const rules =
		raw?.rules === undefined
			? undefined
			: withReadableRules(
					raw.rules,
					[character.reminders, character.remindersGlobal],
					character.id,
					() => {}
				);
	if (rules === undefined) delete entry.rules;
	else entry.rules = rules;
	if (raw?.jinxes !== undefined) entry.jinxes = raw.jinxes;
	return entry;
}

/** The characters of a game the app plays, to copy from. */
export function gameSource(game: string, data: GameData): SourceCharacter[] {
	const json = [{ id: '_meta', name: '', ruleset: game }, ...gameCharacterEntries(game).values()];
	return readSource(json, data)?.characters ?? [];
}

/**
 * The type a character from another game takes in this one: its own when the game has it, else
 * the game's first dealt type on the same side, else its first dealt type.
 */
export function typeInGame(
	type: CharacterType,
	alignment: string | undefined,
	types: readonly TypeRule[]
): CharacterType {
	if (types.some((t) => t.id === type)) return type;
	const dealt = types.filter((t) => (t.role ?? 'dealt') === 'dealt');
	return (dealt.find((t) => t.alignment === alignment) ?? dealt[0] ?? types[0])?.id ?? type;
}

/**
 * The entry to add to a game with these types and info tokens of its own (`cards`, by id). A card
 * of the game it comes from, which this one lacks, is left behind.
 */
export function copiedEntry(
	source: SourceCharacter,
	types: readonly TypeRule[],
	cards: readonly string[] = []
): Json {
	const entry: Json = {
		...source.entry,
		team: typeInGame(source.character.type, source.alignment, types)
	};
	const { rules } = entry;
	if (!isObject(rules) || !isObject(rules.infoTokenCharacters)) return entry;
	const kept = Object.entries(rules.infoTokenCharacters).filter(
		([name]) => !name.startsWith(GAME_CARD) || cards.includes(name.slice(GAME_CARD.length))
	);
	const own: Record<string, unknown> = { ...rules };
	if (kept.length) own.infoTokenCharacters = Object.fromEntries(kept);
	else delete own.infoTokenCharacters;
	entry.rules = own;
	return entry;
}

/**
 * The characters a game with these types can take: not another game's rule characters (a Fabled),
 * unless the game has that type.
 */
export function copyable(
	sources: readonly SourceCharacter[],
	types: readonly TypeRule[]
): SourceCharacter[] {
	return sources.filter((s) => s.role !== 'rule' || types.some((t) => t.id === s.character.type));
}
