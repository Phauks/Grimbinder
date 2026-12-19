/**
 * Choosing your own character (assignment kind `choose-own`, Whale Buffet): the bag deals
 * only a character type, and each player chooses a character of that type from the game's
 * choosable characters. Characters that can't be chosen are left out; `onlyFor` characters
 * are offered only to players of that type (only a Demon may choose the Summoner).
 * Duplicates are allowed where the mode allows them. https://whalebuffet.com/
 */
import type { Character, CharacterId } from '#lib/core/data/types.ts';
import { type TypeCounts } from '#lib/core/rules/setup/distribution.ts';
import type { SeatedType } from '#lib/core/data/types.ts';
import type { GameMode } from './types.ts';
import { pickableCharacters } from './pool.ts';

/** One type per dealt player, of the game's dealt types in `counts`, shuffled like tiles in a bag. */
export function dealTypes(counts: TypeCounts, random: () => number): SeatedType[] {
	const types = Object.entries(counts).flatMap(([type, n]) =>
		Array.from({ length: n }, () => type)
	);
	for (let i = types.length - 1; i > 0; i--) {
		const j = Math.floor(random() * (i + 1));
		[types[i], types[j]] = [types[j], types[i]];
	}
	return types;
}

/**
 * The characters a player dealt `type` may choose: choosable characters of that type, plus
 * those reserved for it, minus `taken` unless the mode allows duplicates.
 */
export function chooseOptions(
	mode: GameMode,
	characters: readonly Character[],
	type: SeatedType,
	taken: readonly CharacterId[] = []
): Character[] {
	const onlyFor = mode.setup.restricted?.onlyFor ?? [];
	const reserved = new Map(onlyFor.map((o) => [o.characterId, o.type]));
	const duplicates = mode.setup.duplicates?.kind === 'allowed';
	const used = new Set(duplicates ? [] : taken);
	return pickableCharacters(mode, characters).filter((c) => {
		if (used.has(c.id)) return false;
		const only = reserved.get(c.id);
		return only ? only === type : c.type === type;
	});
}
