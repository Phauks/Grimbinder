/**
 * The character types a script's characters may name (`team`): Clocktower's, and its game's
 * own, by id or by the game's names for them.
 */
import { readScriptGame, rulesetOf } from './ruleset/index.ts';
import { CHARACTER_TYPES, type CharacterType } from './types.ts';
import type { Json } from './validate.ts';

/**
 * Team spellings seen in the wild: capitals, plurals, US "traveler", or the game's own name for
 * the type ("Wolves"). `known` is every type the script may name, by id and by its game's
 * names for it (`scriptTypes`).
 */
export function normaliseTeam(
	raw: unknown,
	known: ReadonlyMap<string, CharacterType>
): CharacterType | undefined {
	if (typeof raw !== 'string') return undefined;
	let key = raw.trim().toLowerCase().replace(/\s+/g, '');
	if (key === 'traveler' || key === 'travelers') key = 'traveller';
	if (key === 'fable') key = 'fabled';
	if (!known.has(key) && key.endsWith('s')) key = key.slice(0, -1);
	return known.get(key);
}

/**
 * The character types a script's characters may name: Clocktower's, which official characters
 * use, then any other its game has (a game file names its own, such as `villager`), each also
 * by the game's names for it.
 */
export function scriptTypes(metaRaw: Json | undefined): ReadonlyMap<string, CharacterType> {
	const own = metaRaw ? rulesetOf({ meta: readScriptGame(metaRaw, () => {}) }).types : [];
	const known = new Map<string, CharacterType>(CHARACTER_TYPES.map((t) => [t, t]));
	const name = (word: string) => word.toLowerCase().replace(/\s+/g, '');
	for (const type of own) {
		for (const word of [name(type.one), name(type.many)])
			if (!known.has(word)) known.set(word, type.id);
		known.set(type.id, type.id);
	}
	return known;
}
