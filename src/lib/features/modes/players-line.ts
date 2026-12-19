import type { CharacterType } from '#lib/core/data/types.ts';
import { ruleCharacterIds } from '#lib/core/model/selectors.ts';
import type { CharacterLookup, Game } from '#lib/core/model/index.ts';
import { splitPlayers } from '#lib/core/rules/setup/distribution.ts';
import { SEATED_TYPES } from '#lib/core/data/types.ts';
import { typeLabel, typePlural } from '#lib/features/reference/game-words.svelte.ts';
import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
import { isRuleType } from '#lib/core/data/ruleset/ports.ts';

/**
 * Game info's Players row (Trevor, 2026-10-19): the player count, then how the characters
 * split by type, "8 (5 Townsfolk, 1 Outsider, 1 Minion, 1 Demon)". The characters in play
 * once any are assigned, so a setup change such as the Baron's shows; before that, the
 * standard split for the table. Travellers follow only when there are any. Fabled and Loric
 * are not players (Trevor, 2026-10-20): `ruleCharactersLine` gives them a line of their own.
 */
export function playersLine(game: Game, characters: CharacterLookup | undefined): string {
	const seats = game.seating.map((id) => game.seats[id]);
	const counts: Record<CharacterType, number> = {
		townsfolk: 0,
		outsider: 0,
		minion: 0,
		demon: 0,
		traveller: 0,
		fabled: 0,
		loric: 0
	};
	const assigned = seats.flatMap((s) => {
		const type = s.characterId ? characters?.get(s.characterId)?.type : undefined;
		return type ? [type] : [];
	});
	if (assigned.length > 0) {
		for (const type of assigned) counts[type]++;
	} else {
		const split = splitPlayers(seats.length);
		for (const type of SEATED_TYPES) counts[type] = split.counts[type];
		counts.traveller = split.travellers;
	}
	const parts = [
		...SEATED_TYPES.map((type) => count(type, counts[type])),
		...(counts.traveller > 0 ? [count('traveller', counts.traveller)] : [])
	];
	return `${seats.length} (${parts.join(', ')})`;
}

/**
 * The standard split for a table of `players` seats, `travellers` of them Travellers, as the
 * Players row gives it: a sample in Settings, and the line every phone in a room shows (Trevor,
 * 2026-10-26: players shouldn't have to work it out). Only what the table can count: a setup
 * change such as the Baron's is the Storyteller's secret, so it never shows here.
 */
export function standardPlayersLine(players: number, travellers?: number): string {
	const split = splitPlayers(players, travellers);
	const parts = [
		...SEATED_TYPES.map((type) => count(type, split.counts[type])),
		...(split.travellers > 0 ? [count('traveller', split.travellers)] : [])
	];
	return `${players} (${parts.join(', ')})`;
}

/** The seats taking characters from the bag, and the Travellers the town knows about. */
export function dealtSeats(seats: readonly { traveller?: string }[]): {
	dealt: number;
	travellers: number;
} {
	const travellers = seats.filter((s) => s.traveller).length;
	return { dealt: seats.length - travellers, travellers };
}

/**
 * The game's rule characters by type, "1 Fabled, 1 Loric", on a line of their own under the
 * Players row: no player is one (Trevor, 2026-10-20). Empty when there are none.
 */
export function ruleCharactersLine(game: Game, characters: CharacterLookup | undefined): string {
	const ruleset = rulesetOf(game.script);
	const types = ruleset.types.map((t) => t.id).filter((type) => isRuleType(ruleset, type));
	const counts = new Map(types.map((type) => [type, 0]));
	for (const id of ruleCharacterIds(game)) {
		const type = characters?.get(id)?.type;
		if (type !== undefined && counts.has(type)) counts.set(type, (counts.get(type) ?? 0) + 1);
	}
	return types
		.filter((type) => (counts.get(type) ?? 0) > 0)
		.map((type) => count(type, counts.get(type) ?? 0))
		.join(', ');
}

function count(type: CharacterType, n: number): string {
	return `${n} ${n === 1 ? typeLabel(type) : typePlural(type)}`;
}
