/**
 * How many votes put a nominee on the block: at least half the living players, rounded up;
 * a later nominee also needs more votes than the player already on the block (a tie means
 * nobody is on it). Paraphrased from https://wiki.bloodontheclocktower.com/Rules_Explanation
 * and the Glossary ("Execution"). Dead players' ghost votes count towards the total, but the
 * threshold uses only the living. Rules that change this for the whole table (the Voudon) are
 * in `voting-table.ts`.
 */
import type { Alignment, CharacterId } from '#lib/core/data/types.ts';
import { gameFeatures } from '#lib/core/data/ruleset/features.ts';
import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';
import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
import { votesToBlock } from '#lib/core/data/ruleset/ports.ts';
import type { CharacterLookup } from '#lib/core/model/characters.ts';
import { isExiled } from '#lib/core/model/late-players.ts';
import { alignmentOf, inPlay, registersAsDead } from '#lib/core/model/selectors.ts';
import type { Game, SeatId } from '#lib/core/model/types.ts';
import { afterDeath } from './nominations.ts';
import { deadVoteFree, mostVotesWins, type TownVoting } from './voting-table.ts';

export interface BlockThreshold {
	/** Living players (Travellers included). */
	alive: number;
	/**
	 * Votes needed to put a nominee on the block, with nobody on it yet. Undefined in a game
	 * with no day vote the app counts (its `day` is `none`).
	 */
	needed?: number;
	/**
	 * The character whose ability needs no majority today (the Voudon): one vote is enough
	 * and the most votes wins (`voting-table.ts`). Set only when `characters` were given.
	 */
	mostVotes?: CharacterId;
}

/**
 * The living count and the votes needed. With `characters`, a working `noMajority` rule (the
 * Voudon, https://wiki.bloodontheclocktower.com/Voudon) makes it one vote.
 */
export function blockThreshold(full: Game, characters: CharacterLookup): BlockThreshold {
	const game = inPlay(full);
	const alive = game.seating.filter((s) => !game.seats[s].dead).length;
	const mostVotes = characters && mostVotesWins(full, characters);
	if (mostVotes) return { alive, needed: 1, mostVotes };
	const needed = neededToBlock(rulesetOf(full.script), alive);
	return needed === undefined ? { alive } : { alive, needed };
}

/**
 * Votes needed to put the first nominee on the block: the game's day vote (half the living,
 * rounded up, or a majority of them), or undefined when it has none.
 */
function neededToBlock(ruleset: Ruleset, alive: number): number | undefined {
	return votesToBlock(ruleset, alive);
}

/**
 * Players who must support an exile, for the Storyteller, while a living player the game exiles is in play
 * (`neededToExile` over every seat), or undefined when nobody can be exiled.
 */
export function exileThreshold(full: Game, characters: CharacterLookup): number | undefined {
	const game = inPlay(full);
	const exiles = game.seating.some((s) => !game.seats[s].dead && isExiled(full, s, characters));
	return exiles ? neededToExile(game.seating.length) : undefined;
}

/**
 * A seat as players' phones see it (`PublicSeat`): dead as the town sees it, with the ghost
 * vote it has or has spent, or the votes it casts with no token.
 */
export interface TownSeat {
	dead: boolean;
	ghostVote?: 'unused' | 'used';
	votes?: number;
	/** The Traveller in this seat, when the town knows it. */
	traveller?: string;
	/** Exiled, not voted on, though the town doesn't know their character. */
	late?: true;
	/** At the table but not in play yet: left out of every count. */
	notInPlay?: true;
}

/** The day's counts as players' phones show them: the Storyteller's, without the teams. */
export interface TownCounts extends BlockThreshold {
	/** Every seat, dead ones included, for "7/8". */
	total: number;
	ghostVotes: number;
	/** Players who must support an exile, while the town knows a living Traveller is in play. */
	exile?: number;
}

/**
 * The Storyteller's alive count, votes to put a nominee on the block and ghost votes left
 * (`blockThreshold`, `ghostVotesLeft`), worked out the same way from what the town sees
 * (Trevor, 2026-10-27: "should calculate the same way as the information the storyteller
 * would already have access to"). The town's view is all a phone has, so a player who only
 * seems dead counts as dead here. `table` is the table's voting rules the town knows of
 * (`townVoting`): with the Voudon's, one vote is needed and every dead player has a vote.
 * `ruleset` is the game being played, whose day vote sets the votes needed (a majority in
 * Werewolf).
 */
export function townCounts(
	all: readonly TownSeat[],
	table: TownVoting = {},
	ruleset: Ruleset = MAIN_GAME
): TownCounts {
	const seats = all.filter((s) => !s.notInPlay);
	const alive = seats.filter((s) => !s.dead).length;
	const free = table.deadNeedNoToken ? 1 : undefined;
	const ghostVotes = seats.reduce(
		(sum, s) => sum + (s.dead ? (s.votes ?? free ?? (s.ghostVote === 'used' ? 0 : 1)) : 0),
		0
	);
	// The game's own day vote, as the Storyteller's count has it (`blockThreshold`).
	const needed = table.noMajority ? 1 : neededToBlock(ruleset, alive);
	const counts: TownCounts = {
		alive,
		total: seats.length,
		...(needed === undefined ? {} : { needed }),
		ghostVotes
	};
	const exiles = ruleset.latePlayers.removed === 'exile';
	if (exiles && seats.some((s) => (s.traveller || s.late) && !s.dead))
		counts.exile = neededToExile(seats.length);
	return counts;
}

/**
 * Players who must support exiling a Traveller: at least half of every player, alive or dead,
 * Travellers included, rounded up. Anyone may support an exile, dead players without a vote
 * token too, and it is not a vote, so ghost votes are not spent (wiki Glossary, "Exile" and
 * "Player"; the Voudon page's example, where 5 of 12 supporting is not enough).
 */
export function neededToExile(players: number): number {
	return Math.ceil(players / 2);
}

/** Living players by team, for the Storyteller (Trevor, 2026-10-17). */
export interface LivingByTeam {
	alive: number;
	good: number;
	evil: number;
	/** Alive with no alignment yet (a Traveller before the Storyteller sets it). */
	unknown: number;
	/** Any other team a game has. */
	[alignment: string]: number;
}

/** Living players on each team, by the alignment the rules use (overrides win). */
export function livingByTeam(game: Game): LivingByTeam {
	const out: LivingByTeam = { alive: 0, good: 0, evil: 0, unknown: 0 };
	for (const seatId of game.seating) {
		// Not in play yet: not living in the game (`Seat.notInPlay`).
		if (game.seats[seatId].dead || game.seats[seatId].notInPlay) continue;
		out.alive++;
		const alignment = alignmentOf(game, seatId);
		if (alignment) out[alignment] = (out[alignment] ?? 0) + 1;
		else out.unknown++;
	}
	return out;
}

/**
 * The teams the living are counted for, in the order the game's file lists them (Trevor,
 * 2026-12-23: the count pill accounts for other teams): its first two always, any other once
 * a player in play is on it, dead or alive, so a game without Vampires shows none and a team
 * keeps its count when its last player dies. A team that wins alone (Ultimate Werewolf's
 * Tanner) counts as any other, so the teams add up to the living. None in a game with fewer than
 * two sides.
 */
export function teamsCounted(game: Game): Alignment[] {
	const ruleset = rulesetOf(game.script);
	if (!gameFeatures(ruleset).has('teams')) return [];
	const table = inPlay(game);
	const seated = new Set(table.seating.map((seatId) => alignmentOf(table, seatId)));
	return ruleset.alignments.map((a) => a.id).filter((id, i) => i < 2 || seated.has(id));
}

/**
 * Ghost votes still to use (Trevor, 2026-10-17): players who register as dead and have not
 * spent theirs. A dead player keeps one vote for the rest of the game
 * (https://wiki.bloodontheclocktower.com/Dead_Player); one who votes without a token
 * (`votesWithoutToken`) adds their votes on a nomination.
 */
export function ghostVotesLeft(game: Game, characters: CharacterLookup): number {
	return seatsBehind(game, 'ghostVotes', characters).reduce(
		(sum, seatId) => sum + counts(game, 'ghostVotes', seatId, characters),
		0
	);
}

/**
 * A dead player's votes on each nomination that need no vote token (`afterDeath`, the Banshee
 * killed by the Demon votes twice: https://wiki.bloodontheclocktower.com/Banshee; else 1 while
 * a `deadNeedNoToken` rule works, the Voudon: https://wiki.bloodontheclocktower.com/Voudon),
 * or undefined when they vote with their one ghost vote, as the dead do.
 */
export function votesWithoutToken(
	game: Game,
	seatId: SeatId,
	characters: CharacterLookup
): number | undefined {
	// A game whose dead never vote (Werewolf's `death.vote`: none) has no ghost votes at all.
	if (!deadVote(game) && registersAsDead(game, seatId, characters)) return 0;
	const own = afterDeath(game, seatId, characters)?.votes;
	if (own !== undefined) return own;
	return registersAsDead(game, seatId, characters) && deadVoteFree(game, characters)
		? 1
		: undefined;
}

/**
 * `votesWithoutToken` as the town knows it: the Banshee's death to the Demon is announced to
 * everyone (https://wiki.bloodontheclocktower.com/Banshee), so the players' grim shows it, but
 * only once the cause is recorded. A death with no recorded cause still shows a ghost vote, so
 * a dead player's character is never told to the town by guesswork. A table rule (the
 * Voudon's) is left to the phone (`townVoting`), so a seat never shows whether it works.
 */
export function publicVotesWithoutToken(
	game: Game,
	seatId: SeatId,
	characters: CharacterLookup
): number | undefined {
	if (!deadVote(game) && game.seats[seatId]?.dead) return 0;
	if (game.seats[seatId]?.deathCause === undefined) return undefined;
	return afterDeath(game, seatId, characters)?.votes;
}

/**
 * Whether the dead keep a vote in this game (its `death` part): once in Blood on the Clocktower,
 * never in Werewolf (Trevor, 2026-12-17: ghost votes are specific to Clocktower).
 */
export function deadVote(game: Game): boolean {
	return rulesetOf(game.script).death.vote !== 'none';
}

/** A day count the Storyteller can open to see how it was worked out (Trevor, 2026-10-19). */
export type DayCount = 'alive' | 'ghostVotes' | `team:${Alignment}`;

/**
 * The seats behind a day count, in seat order: every seat for `alive` (dead ones included,
 * so "7/8" shows who is missing), the living on a team for `team:<id>`, and everyone
 * who registers as dead for `ghostVotes` (spent votes included). Each count above is the
 * sum of what `counts` gives these seats.
 */
export function seatsBehind(game: Game, count: DayCount, characters: CharacterLookup): SeatId[] {
	return game.seating.filter((s) => {
		if (count === 'alive') return true;
		if (count === 'ghostVotes') return registersAsDead(game, s, characters);
		return !game.seats[s].dead && `team:${alignmentOf(game, s)}` === count;
	});
}

/** What a seat from `seatsBehind` adds to the count: 0, 1, or a token-free voter's votes. */
export function counts(
	game: Game,
	count: DayCount,
	seatId: SeatId,
	characters: CharacterLookup
): number {
	if (count === 'alive') return game.seats[seatId].dead ? 0 : 1;
	if (count === 'ghostVotes')
		return (
			votesWithoutToken(game, seatId, characters) ?? (game.seats[seatId].ghostVoteUsed ? 0 : 1)
		);
	return 1;
}
