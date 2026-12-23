/**
 * The standard character distribution: how many Townsfolk, Outsiders, Minions and Demons
 * for 5 to 15 players, and Travellers for everyone beyond 15.
 *
 * https://wiki.bloodontheclocktower.com/Setup says to use the counts on the setup sheet
 * (the wiki does not print the table as text) and that players beyond fifteen join as
 * Travellers. The counts below are the ones on the physical setup sheet and the Traveller
 * sheet (02-game-rules-primer.md §2). They follow a pattern: one more Minion every three
 * players from 10, and Outsiders cycling 0, 1, 2 within each band of three. The table lives in
 * the Blood on the Clocktower ruleset's setup port (`data/ruleset/botc.json`).
 */

import { inTypeWords } from '#lib/core/data/ruleset/type-text.ts';
import type { SeatedType } from '#lib/core/data/types.ts';
import { BOTC } from '#lib/core/data/ruleset/botc.ts';
import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';
import {
	restType,
	rowAt,
	spansAt,
	typeSpan,
	type DealSetup,
	type Span
} from '#lib/core/data/ruleset/deal-counts.ts';
import { dealtRange } from '#lib/core/data/ruleset/ports.ts';
import type { TypeRole } from '#lib/core/data/ruleset/parts/types.ts';
import type { Ruleset } from '#lib/core/data/ruleset/types.ts';

/**
 * How many characters of each type dealt from the bag: the game's own dealt types
 * (`gameDealtTypes`), Townsfolk, Outsiders, Minions and Demons in Clocktower.
 */
export type TypeCounts = Record<SeatedType, number>;

export const { min: MIN_PLAYERS, max: MAX_DEALT_PLAYERS } = dealtRange(MAIN_GAME);

type Distribution = Readonly<Record<number, Readonly<TypeCounts>>>;

/** The parts of a game that say what it deals, whichever way it is played. */
export interface DealtGame {
	readonly types: readonly { readonly id: string; readonly role?: TypeRole }[];
	readonly setup: DealSetup;
}

/**
 * Every character type a game deals from the bag, in its file's order (`role` dealt):
 * Clocktower's Townsfolk, Outsiders, Minions and Demons, or a game's own.
 */
export function gameDealtTypes(ruleset: Pick<DealtGame, 'types'>): SeatedType[] {
	return ruleset.types.filter((t) => (t.role ?? 'dealt') === 'dealt').map((t) => t.id);
}

/** Every one of the game's dealt types at 0. */
export function noCounts(ruleset: Pick<DealtGame, 'types'>): TypeCounts {
	return Object.fromEntries(gameDealtTypes(ruleset).map((t) => [t, 0]));
}

/**
 * The type that fills the seats the others leave: the one the game says is everyone else, or its
 * first dealt type (Townsfolk).
 */
export function fillType(ruleset: DealtGame): SeatedType {
	const types = gameDealtTypes(ruleset);
	const rest = restType(ruleset.setup.counts);
	return types.find((type) => type === rest) ?? types[0] ?? 'townsfolk';
}

/** A ruleset's setup table, indexed by player count, every dealt type counted. */
function table(ruleset: DealtGame): Distribution {
	const { min, max } = ruleset.setup;
	const types = gameDealtTypes(ruleset);
	return Object.fromEntries(
		Array.from({ length: max - min + 1 }, (_, i) => {
			const players = min + i;
			const counts = rowAt(ruleset.setup, players) ?? {};
			return [players, Object.fromEntries(types.map((t) => [t, counts[t] ?? 0]))];
		})
	);
}

/** Indexed by player count, 5 to 15: the ruleset's setup table (`data/ruleset/botc.json`). */
export const BASE_DISTRIBUTION = table(MAIN_GAME);

/** A game's setup table, indexed by player count (BotC's is `BASE_DISTRIBUTION`). */
export function distribution(ruleset: DealtGame): Distribution {
	return ruleset === MAIN_GAME ? BASE_DISTRIBUTION : table(ruleset);
}

/**
 * The fewest and most of a type `dealt` players are usually dealt: two numbers where the host
 * picks within a range, else `baseCounts` twice.
 */
export function usualSpan(dealt: number, type: SeatedType, ruleset: Ruleset): Span {
	const count = baseCounts(dealt, ruleset)[type] ?? 0;
	return spansAt(ruleset.setup, dealt)?.[type] ?? { least: count, most: count };
}

/**
 * The character types a game deals at some player count: Werewolf has no Outsiders or Minions.
 * With no rules for its counts, every type the game deals.
 */
export function dealtTypes({ types, setup }: DealtGame): SeatedType[] {
	const dealt = gameDealtTypes({ types });
	return setup.counts ? dealt.filter((type) => (typeSpan(setup, type)?.most ?? 0) > 0) : dealt;
}

/**
 * The fewest and most of a type the game deals over its player counts, or undefined for a type
 * the bag never deals and in a game with no setup sheet, where the host picks them.
 */
export function typeCountRange(ruleset: DealtGame, type: string): Span | undefined {
	if (!ruleset.setup.counts || !gameDealtTypes(ruleset).includes(type)) return undefined;
	return typeSpan(ruleset.setup, type);
}

export interface PlayerSplit {
	/** Players who take a character from the bag. */
	dealt: number;
	/** Players who join as Travellers. */
	travellers: number;
	counts: TypeCounts;
	warnings: string[];
}

/**
 * Splits `players` into dealt players and Travellers and gives the standard counts.
 * `travellers` defaults to everyone beyond 15; pass it when players chose to travel in a
 * smaller game. Never throws: odd inputs give a best-effort answer and a warning.
 */
export function splitPlayers(
	players: number,
	travellers?: number,
	ruleset: Ruleset = MAIN_GAME
): PlayerSplit {
	const { min, max } = dealtRange(ruleset);
	const warnings: string[] = [];
	const total = Math.max(0, Math.floor(players));
	let extra = travellers ?? Math.max(0, total - max);
	extra = Math.min(Math.max(0, Math.floor(extra)), total);
	const dealt = total - extra;
	if (dealt > max) {
		warnings.push(
			inTypeWords(
				`${dealt} players are taking characters from the bag; the setup sheet stops at ${max}, so the extra players are usually {traveller_many}.`,
				ruleset
			)
		);
	}
	if (dealt < min) {
		warnings.push(
			inTypeWords(
				`${ruleset.name} needs at least ${min} players who are not {traveller_many}; ${dealt} ${dealt === 1 ? 'is' : 'are'} not enough for a standard game.`,
				ruleset
			)
		);
	}
	return { dealt, travellers: extra, counts: { ...baseCounts(dealt, ruleset) }, warnings };
}

/**
 * Standard counts for `dealt` players; outside the ruleset's table, the nearest sensible counts:
 * past it, the extra players take the type everyone else is (`fillType`, Townsfolk).
 */
export function baseCounts(dealt: number, ruleset: Ruleset = MAIN_GAME): TypeCounts {
	const { min, max } = dealtRange(ruleset);
	const rows = distribution(ruleset);
	const first = fillType(ruleset);
	if (dealt >= min && dealt <= max) return { ...noCounts(ruleset), ...rows[dealt] };
	if (dealt > max) {
		const top = { ...noCounts(ruleset), ...rows[max] };
		return { ...top, [first]: (top[first] ?? 0) + dealt - max };
	}
	if (ruleset !== BOTC) {
		// Below another game's table: its smallest table, with fewer of the type everyone else is.
		const low = { ...noCounts(ruleset), ...rows[min] };
		return { ...low, [first]: Math.max(0, (low[first] ?? 0) - (min - dealt)) };
	}
	// Fewer than 5: one Demon, one Minion if there is room, the rest Townsfolk.
	const demon = dealt > 0 ? 1 : 0;
	const minion = dealt > 2 ? 1 : 0;
	return { townsfolk: Math.max(0, dealt - demon - minion), outsider: 0, minion, demon };
}
