import type { CharacterType } from '#lib/core/data/types.ts';
import { ruleCharacterIds } from '#lib/core/model/selectors.ts';
import type { CharacterLookup, Game } from '#lib/core/model/index.ts';
import type { Span } from '#lib/core/data/ruleset/deal-counts.ts';
import { spanText } from '#lib/features/setup/span-text.ts';
import { gameDealtTypes, splitPlayers, usualSpan } from '#lib/core/rules/setup/distribution.ts';
import { typeLabel, typePlural } from '#lib/features/reference/game-words.svelte.ts';
import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';
import { isRuleType, joinsGame } from '#lib/core/data/ruleset/ports.ts';
import type { Ruleset } from '#lib/core/data/ruleset/types.ts';

/**
 * Game info's Players row (Trevor, 2026-10-19): the player count, then how the characters
 * split by type, "8 (5 Townsfolk, 1 Outsider, 1 Minion, 1 Demon)". The characters in play
 * once any are assigned, so a setup change such as the Baron's shows; before that, the
 * standard split for the table. Travellers follow only when there are any. Fabled and Loric
 * are not players (Trevor, 2026-10-20): `ruleCharactersLine` gives them a line of their own.
 */
export function playersLine(game: Game, characters: CharacterLookup | undefined): string {
	const ruleset = rulesetOf(game.script);
	const seats = game.seating.map((id) => game.seats[id]);
	const assigned = seats.flatMap((s) => {
		const type = s.characterId ? characters?.get(s.characterId)?.type : undefined;
		return type ? [type] : [];
	});
	if (assigned.length === 0) return standardPlayersLine(seats.length, undefined, ruleset);
	const counts = new Map<CharacterType, number>();
	for (const type of assigned) counts.set(type, (counts.get(type) ?? 0) + 1);
	return `${seats.length} (${splitLine(ruleset, counts)})`;
}

/**
 * The standard split for a table of `players` seats, `travellers` of them joining beyond the
 * table (Travellers), as the Players row gives it: a sample in Settings, and the line every
 * phone in a room shows (Trevor, 2026-10-26: players shouldn't have to work it out). Only what
 * the table can count: a setup change such as the Baron's is the Storyteller's secret, so it
 * never shows here. A game with no type that joins beyond the table deals every seat.
 */
export function standardPlayersLine(
	players: number,
	travellers?: number,
	ruleset: Ruleset = MAIN_GAME
): string {
	const joins = joinsTypes(ruleset);
	const split = splitPlayers(players, joins.length > 0 ? travellers : 0, ruleset);
	const counts = new Map<CharacterType, number | Span>(
		gameDealtTypes(ruleset).map((type) => [type, usualSpan(split.dealt, type, ruleset)])
	);
	if (joins[0] !== undefined) counts.set(joins[0], split.travellers);
	return `${players} (${splitLine(ruleset, counts)})`;
}

/** The game's dealt types, each with its count, then any type joining beyond the table that has some. */
function splitLine(ruleset: Ruleset, counts: ReadonlyMap<CharacterType, number | Span>): string {
	return [
		...gameDealtTypes(ruleset).map((type) => count(type, counts.get(type) ?? 0)),
		...joinsTypes(ruleset)
			.filter((type) => counts.get(type))
			.map((type) => count(type, counts.get(type) ?? 0))
	].join(', ');
}

function joinsTypes(ruleset: Ruleset): CharacterType[] {
	return ruleset.types.map((t) => t.id).filter((type) => joinsGame(ruleset, type));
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

function count(type: CharacterType, n: number | Span): string {
	const text = typeof n === 'number' ? String(n) : spanText(n);
	return `${text} ${text === '1' ? typeLabel(type) : typePlural(type)}`;
}
