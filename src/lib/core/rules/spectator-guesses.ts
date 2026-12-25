/**
 * What spectators are asked to guess in a game (plan M174), and who was right once its grimoire
 * is shared. The team that hides is the one its night killer is on: Clocktower's evil team, the
 * Werewolves, the Mafia. A game with no such team has nothing to guess here.
 */
import type { Alignment, CharacterType } from '#lib/core/data/index.ts';
import { isNightKillType, setupCounts } from '#lib/core/data/ruleset/ports.ts';
import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
import {
	alignmentOf,
	isTraveller,
	typeOf,
	type CharacterLookup,
	type Game,
	type SeatId
} from '#lib/core/model/index.ts';
import { mostPicks, type GuessResult } from '#lib/core/sync/room-guesses.ts';

export interface GuessQuestion {
	team: Alignment;
	/** How many to pick: as many as this many players usually have on that team. */
	most: number;
	/** The one of them to name, where the team has a single leader among others (the Demon). */
	lead?: CharacterType;
}

/** The question for a table of `players`, Travellers aside. */
export function guessQuestion(ruleset: Ruleset, players: number): GuessQuestion | undefined {
	const killer = ruleset.types.find((t) => t.nightKill === true);
	const team = killer?.alignment;
	if (!killer || !team || players < 3) return undefined;
	const mates = ruleset.types.filter(
		(t) => t.alignment === team && (t.role ?? 'dealt') === 'dealt'
	);
	const counts = setupCounts(ruleset, players);
	const usual = mates.reduce((sum, t) => sum + (counts?.[t.id] ?? 0), 0);
	const cap = mostPicks(players);
	return {
		team,
		most: usual ? Math.min(usual, cap) : cap,
		...(mates.length > 1 && counts?.[killer.id] === 1 ? { lead: killer.id as CharacterType } : {})
	};
}

/** Who was on the team, and which of them its leader, as the game ended. */
export interface GuessAnswer {
	team: SeatId[];
	lead: SeatId[];
}

export function guessAnswer(
	game: Game,
	characters: CharacterLookup,
	ruleset: Ruleset,
	question: GuessQuestion
): GuessAnswer {
	const team = Object.values(game.seats)
		.map((s) => s.seatId)
		.filter((id) => alignmentOf(game, id) === question.team && !isTraveller(game, id, characters));
	const lead = question.lead
		? team.filter((id) => isNightKillType(ruleset, typeOf(game, id, characters)))
		: [];
	return { team, lead };
}

export interface ScoredGuess extends GuessResult {
	right: number;
	/** They named the leader too. */
	found: boolean;
}

/** Best first: the most right, the fewest wrong, the leader named, then who knew it soonest. */
export function scoreGuesses(
	guesses: readonly GuessResult[],
	{ team, lead }: GuessAnswer
): ScoredGuess[] {
	// A game's first night comes before its first day; one that opens with a day still sorts well.
	const when = ({ since }: GuessResult) => since.number * 2 + (since.kind === 'day' ? 1 : 0);
	return guesses
		.map((g) => ({
			...g,
			right: g.picks.filter((seat) => team.includes(seat)).length,
			found: g.lead !== undefined && lead.includes(g.lead)
		}))
		.sort(
			(a, b) =>
				b.right - a.right ||
				a.picks.length - b.picks.length ||
				Number(b.found) - Number(a.found) ||
				when(a) - when(b)
		);
}

/** How many spectators picked each seat, the most picked first; seats nobody picked are left out. */
export function guessCounts(guesses: readonly GuessResult[]): { seatId: SeatId; count: number }[] {
	const counts = new Map<SeatId, number>();
	for (const { picks } of guesses)
		for (const seat of picks) counts.set(seat, (counts.get(seat) ?? 0) + 1);
	return [...counts]
		.map(([seatId, count]) => ({ seatId, count }))
		.sort((a, b) => b.count - a.count);
}
