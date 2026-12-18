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

import { SEATED_TYPES, type SeatedType } from '#lib/core/data/types.ts';
import { BOTC } from '#lib/core/data/ruleset/botc.ts';
import { dealtRange, freeSetup, setupCounts } from '#lib/core/data/ruleset/ports.ts';
import type { Ruleset } from '#lib/core/data/ruleset/types.ts';

export type TypeCounts = Record<SeatedType, number>;

export const { min: MIN_PLAYERS, max: MAX_DEALT_PLAYERS } = dealtRange(BOTC);

type Distribution = Readonly<Record<number, Readonly<TypeCounts>>>;

/** A ruleset's setup table, indexed by player count, every seated type counted. */
function table(ruleset: Ruleset): Distribution {
	const { min, max } = dealtRange(ruleset);
	return Object.fromEntries(
		Array.from({ length: max - min + 1 }, (_, i) => {
			const players = min + i;
			const counts = setupCounts(ruleset, players) ?? {};
			const typed = Object.fromEntries(SEATED_TYPES.map((t) => [t, counts[t] ?? 0]));
			return [players, typed as TypeCounts];
		})
	);
}

/** Indexed by player count, 5 to 15: the ruleset's setup table (`data/ruleset/botc.json`). */
export const BASE_DISTRIBUTION = table(BOTC);

/** A game's setup table, indexed by player count (BotC's is `BASE_DISTRIBUTION`). */
export function distribution(ruleset: Ruleset): Distribution {
	return ruleset === BOTC ? BASE_DISTRIBUTION : table(ruleset);
}

/**
 * The character types a game deals at some player count: Werewolf has no Outsiders or Minions.
 * With no setup sheet (`free`), every type the game has that is dealt.
 */
export function dealtTypes(ruleset: Ruleset): SeatedType[] {
	if (freeSetup(ruleset)) {
		const own = new Set<string>(ruleset.types.map((t) => t.id));
		return SEATED_TYPES.filter((type) => own.has(type));
	}
	const rows = Object.values(distribution(ruleset));
	return SEATED_TYPES.filter((type) => rows.some((row) => row[type] > 0));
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
	ruleset: Ruleset = BOTC
): PlayerSplit {
	const { min, max } = dealtRange(ruleset);
	const warnings: string[] = [];
	const total = Math.max(0, Math.floor(players));
	let extra = travellers ?? Math.max(0, total - max);
	extra = Math.min(Math.max(0, Math.floor(extra)), total);
	const dealt = total - extra;
	if (dealt > max) {
		warnings.push(
			`${dealt} players are taking characters from the bag; the setup sheet stops at ${max}, so the extra players are usually Travellers.`
		);
	}
	if (dealt < min) {
		warnings.push(
			`${ruleset.name} needs at least ${min} players who are not Travellers; ${dealt} ${dealt === 1 ? 'is' : 'are'} not enough for a standard game.`
		);
	}
	return { dealt, travellers: extra, counts: { ...baseCounts(dealt, ruleset) }, warnings };
}

/** Standard counts for `dealt` players; outside the ruleset's table, the nearest sensible counts. */
export function baseCounts(dealt: number, ruleset: Ruleset = BOTC): TypeCounts {
	const { min, max } = dealtRange(ruleset);
	const rows = distribution(ruleset);
	if (dealt >= min && dealt <= max) return { ...rows[dealt] };
	if (dealt > max) {
		const top = rows[max];
		return { ...top, townsfolk: top.townsfolk + dealt - max };
	}
	if (ruleset !== BOTC) {
		// Below another game's table: its smallest table, with fewer Townsfolk.
		const low = rows[min];
		return { ...low, townsfolk: Math.max(0, low.townsfolk - (min - dealt)) };
	}
	// Fewer than 5: one Demon, one Minion if there is room, the rest Townsfolk.
	const demon = dealt > 0 ? 1 : 0;
	const minion = dealt > 2 ? 1 : 0;
	return { townsfolk: Math.max(0, dealt - demon - minion), outsider: 0, minion, demon };
}
