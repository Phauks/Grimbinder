import { typeTone, type TypeTone } from '#lib/core/data/character-type.ts';
import type { CharacterType } from '#lib/core/data/types.ts';
import { ruleCharacterIds, typeOf } from '#lib/core/model/selectors.ts';
import type { CharacterLookup, Game } from '#lib/core/model/index.ts';
import type { Span } from '#lib/core/data/ruleset/deal-counts.ts';
import { spanText } from '#lib/features/setup/span-text.ts';
import { gameDealtTypes, splitPlayers, usualSpan } from '#lib/core/rules/setup/distribution.ts';
import { typeLabel, typePlural } from '#lib/features/reference/game-words.svelte.ts';
import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';
import { isRuleType, joinsGame } from '#lib/core/data/ruleset/ports.ts';
import type { Ruleset } from '#lib/core/data/ruleset/types.ts';

/** One character type's count at a table, for a box in Game info or a part of its line. */
export interface TypeCount {
	type: CharacterType;
	/** The count as shown: "5", or a range where the game leaves it open. */
	count: string;
	/** The type's name, singular or plural to match. */
	name: string;
	/** The colour its box takes (`data-type-band`). */
	tone: TypeTone | undefined;
}

/** How a table's players split by type: Game info's Players part. */
export interface PlayerCounts {
	total: number;
	types: TypeCount[];
}

/**
 * Game info's players (Trevor, 2026-10-19): the player count, then how the characters split by
 * type. The characters in play once any are assigned, so a setup change such as the Baron's
 * shows; before that, the standard split for the table. Travellers follow only when there are
 * any. Fabled and Loric are not players (Trevor, 2026-10-20): `ruleCharactersLine` gives them a
 * line of their own.
 */
export function playerCounts(game: Game, characters: CharacterLookup | undefined): PlayerCounts {
	const ruleset = rulesetOf(game.script);
	const seats = game.seating.map((id) => game.seats[id]);
	const assigned = seats.flatMap((s) => {
		// Who they really are, so a Drunk's Townsfolk token counts as the Outsider it is.
		const type = characters && typeOf(game, s.seatId, characters);
		return type ? [type] : [];
	});
	if (assigned.length === 0) return standardPlayerCounts(seats.length, undefined, ruleset);
	const counts = new Map<CharacterType, number>();
	for (const type of assigned) counts.set(type, (counts.get(type) ?? 0) + 1);
	return { total: seats.length, types: splitTypes(ruleset, counts) };
}

/**
 * The standard split for a table of `players` seats, `travellers` of them joining beyond the
 * table (Travellers): what every phone in a room shows (Trevor, 2026-10-26: players shouldn't
 * have to work it out). Only what the table can count: a setup change such as the Baron's is
 * the Storyteller's secret, so it never shows here. A game with no type that joins beyond the
 * table deals every seat.
 */
export function standardPlayerCounts(
	players: number,
	travellers?: number,
	ruleset: Ruleset = MAIN_GAME
): PlayerCounts {
	const joins = joinsTypes(ruleset);
	const split = splitPlayers(players, joins.length > 0 ? travellers : 0, ruleset);
	const counts = new Map<CharacterType, number | Span>(
		gameDealtTypes(ruleset).map((type) => [type, usualSpan(split.dealt, type, ruleset)])
	);
	if (joins[0] !== undefined) counts.set(joins[0], split.travellers);
	return { total: players, types: splitTypes(ruleset, counts) };
}

/** The counts in one line, "8 (5 Townsfolk, 1 Outsider, 1 Minion, 1 Demon)", for the board. */
export function playersLine({ total, types }: PlayerCounts): string {
	return `${total} (${types.map(countText).join(', ')})`;
}

/** The game's dealt types, each with its count, then any type joining beyond the table that has some. */
function splitTypes(
	ruleset: Ruleset,
	counts: ReadonlyMap<CharacterType, number | Span>
): TypeCount[] {
	return [
		...gameDealtTypes(ruleset),
		...joinsTypes(ruleset).filter((type) => counts.get(type))
	].map((type) => typeCount(type, counts.get(type) ?? 0, ruleset));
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
		.map((type) => countText(typeCount(type, counts.get(type) ?? 0, ruleset)))
		.join(', ');
}

function typeCount(type: CharacterType, n: number | Span, ruleset: Ruleset): TypeCount {
	const count = typeof n === 'number' ? String(n) : spanText(n);
	const name = count === '1' ? typeLabel(type) : typePlural(type);
	return { type, count, name, tone: typeTone(type, ruleset) };
}

const countText = ({ count, name }: TypeCount): string => `${count} ${name}`;
