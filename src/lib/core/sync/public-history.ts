/**
 * The game so far as the town saw it, for players' own History (Trevor, 2026-12-23): each day's
 * nominations with the hands raised, who was executed or exiled, and who was dead at dawn.
 *
 * Built field by field from what happens in front of everyone, like the public projection. A
 * death never says its cause, and a vote is only the hands, the count as it was said out loud
 * (a hand worth three, or that counts against, is heard as it is counted) and the votes the table
 * needed: that someone who looks dead is not stays with the Storyteller. Votes cast with eyes
 * closed are left out. A night is told once it is over.
 */
import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
import { appliedEntries } from '#lib/core/engine/applied-entries.ts';
import { applyEvents, type GameLog, type LogEntry } from '#lib/core/engine/index.ts';
import type { CharacterLookup } from '#lib/core/model/characters.ts';
import type {
	DayEntryId,
	DayLog,
	Game,
	NominationVotes,
	Seat,
	SeatId
} from '#lib/core/model/types.ts';
import {
	nominationLog,
	onTheBlock,
	voteOutcome,
	type NominationResult
} from '#lib/core/rules/day/nomination-log.ts';
import { townCounts } from '#lib/core/rules/day/voting.ts';
import { townVoting, votesSecret } from '#lib/core/rules/day/voting-table.ts';
import { gameNightNumber, opensWithDay, playsNights } from '#lib/core/rules/game-phase.ts';
import { appearsDead, publicProjection } from './public-projection.ts';
import type { NominationOutcome } from './room-nomination-vote.ts';

/** A seat by its place in `PublicHistory.seats`, so a long game stays a small message. */
type SeatIndex = number;

export interface PublicNomination {
	/** Left out when the Storyteller nominated (the Bishop). */
	by?: SeatIndex;
	of: SeatIndex;
	/** Left out until the votes are counted, and when they were `secret`. */
	votes?: { hands: SeatIndex[]; count: number; needed?: number };
	/** Everyone voted with eyes closed, so nobody was told the votes. */
	secret?: true;
	/** What the hands came to as the table counts them; `executed` once they were. */
	result?: NominationResult;
}

interface Changes {
	/** Dead when it ended and not when it began, but for a day's executed and exiled. */
	died: SeatIndex[];
	/** The other way round. */
	revived: SeatIndex[];
}

export type PublicStage = Changes &
	(
		| { kind: 'night'; number: number }
		| {
				kind: 'day';
				number: number;
				/** In the order they were made. */
				nominations: PublicNomination[];
				executed: SeatIndex[];
				exiled: SeatIndex[];
		  }
	);

export interface PublicHistory {
	seats: SeatId[];
	/** Every night that is over and every day begun, oldest first. */
	stages: PublicStage[];
}

/** Who is about to be executed, unless someone gets more votes. */
export interface PublicBlock {
	seatId: SeatId;
	votes: number;
}

/** A nomination's votes as the table saw them when they were counted. */
type TownVote = { secret: true } | { hands: SeatId[]; count: number; needed?: number };

/** Who the town took for dead. */
type Dead = ReadonlySet<SeatId>;

/** A day being replayed: who looked dead as it began, and as its night did. */
interface DayMarks {
	dawn: Dead;
	/** Who looked dead when the day ended, by the surest sign of it so far. */
	dusk?: { dead: Dead; sure: boolean };
}

export interface HistorySource {
	log: GameLog;
	characters: CharacterLookup;
	/** When this device saw each night begin, by its number. */
	nights?: Readonly<Record<number, number>>;
	/** Whether the seat holds a late player whose character the town knows (`publicProjection`). */
	publicTraveller?: (seat: Seat) => boolean;
}

export function publicHistory(source: HistorySource): PublicHistory {
	const { characters, nights = {} } = source;
	const votes = new Map<DayEntryId, TownVote>();
	const days: DayMarks[] = [];
	let game: Game | undefined;
	for (const entry of appliedEntries(source.log)) {
		const before = game;
		game = applyEvents(game, entry.events);
		if (!before || !game) continue;
		const day = days.at(-1);
		if (day && !day.dusk?.sure) markDusk(day, entry, before, game, nights, characters);
		if (game.pastDays.length > before.pastDays.length)
			days.push({ dawn: deadIn(game, characters) });
		for (const event of entry.events)
			if (
				event.type === 'DayEntryReplaced' &&
				event.entry.kind === 'nomination' &&
				event.entry.votes
			)
				votes.set(
					event.entry.entryId,
					townVote(before, event.entry.votes, votes.get(event.entry.entryId), source)
				);
	}
	return game ? told(game, days, votes, characters) : { seats: [], stages: [] };
}

/** Today's nominations, or none once one of them was secret: nobody was told where that left the block. */
function openly({ stages }: PublicHistory): PublicNomination[] {
	const day = stages.at(-1);
	return day?.kind === 'day' && !day.nominations.some((n) => n.secret) ? day.nominations : [];
}

/** Who is on the block, in a day under way. */
export function publicBlock(history: PublicHistory): PublicBlock | undefined {
	const nomination = onTheBlock(openly(history));
	return nomination?.votes
		? { seatId: history.seats[nomination.of], votes: nomination.votes.count }
		: undefined;
}

/** What the votes on the day's nomination number `at`, from 0, came to, as the table saw it. */
export function publicOutcome(history: PublicHistory, at: number): NominationOutcome | undefined {
	const today = openly(history);
	const outcome = at in today ? voteOutcome(today, today[at]) : undefined;
	if (!outcome) return undefined;
	const { result, before } = outcome;
	return { result, ...(before ? { before: history.seats[before.of] } : {}) };
}

function deadIn(game: Game, characters: CharacterLookup): Dead {
	return new Set(game.seating.filter((id) => appearsDead(game.seats[id], characters)));
}

/**
 * Notes when the day ended: when this device saw the night begin or its Dusk was ticked, else
 * after the day's last execution or exile, as the dawn's announcements have it (`recentDeaths`).
 */
function markDusk(
	day: DayMarks,
	entry: LogEntry,
	before: Game,
	after: Game,
	nights: Readonly<Record<number, number>>,
	characters: CharacterLookup
): void {
	const began = nights[gameNightNumber(before)];
	if (entry.command === 'Dusk' || (began !== undefined && entry.at >= began))
		day.dusk = { dead: deadIn(before, characters), sure: true };
	else if (
		entry.events.some(
			(e) =>
				e.type === 'DayEntryAdded' && (e.entry.kind === 'execution' || e.entry.kind === 'exile')
		)
	)
		day.dusk = { dead: deadIn(after, characters), sure: false };
}

/** A vote as the table heard it counted. */
function townVote(
	game: Game,
	{ voters, secret, count = voters.length }: NominationVotes,
	old: TownVote | undefined,
	{ characters, publicTraveller }: HistorySource
): TownVote {
	if (secret || votesSecret(game, characters)) return { secret: true };
	const { seats } = publicProjection(game, publicTraveller, undefined, undefined, characters);
	// Corrected later, a vote keeps what it needed then, as the Storyteller's record does.
	const needed =
		old && 'hands' in old
			? old.needed
			: townCounts(seats, townVoting(seats, characters), rulesetOf(game.script)).needed;
	return { hands: voters, count, ...(needed === undefined ? {} : { needed }) };
}

/** The days and nights in order, from the day logs as they ended up. */
function told(
	game: Game,
	days: readonly DayMarks[],
	votes: ReadonlyMap<DayEntryId, TownVote>,
	characters: CharacterLookup
): PublicHistory {
	const seats: SeatId[] = [...game.seating];
	const at = (id: SeatId): SeatIndex => {
		const known = seats.indexOf(id);
		return known >= 0 ? known : seats.push(id) - 1;
	};
	const changes = (from: Dead, to: Dead, told: readonly SeatId[] = []): Changes => ({
		died: [...to].filter((id) => !from.has(id) && !told.includes(id)).map(at),
		revived: [...from].filter((id) => !to.has(id)).map(at)
	});
	const logs = [...game.pastDays, game.today];
	const withNights = playsNights(game);
	const stages: PublicStage[] = [];
	if (days.length > 0 && withNights && !opensWithDay(game))
		stages.push({ kind: 'night', number: 1, ...changes(new Set(), days[0].dawn) });
	days.forEach(({ dawn, dusk }, i) => {
		const number = i + 1;
		const next = days[i + 1]?.dawn;
		const now = next ?? deadIn(game, characters);
		// With no sign of when it ended, a day that is over had no deaths of its own.
		const ended = !withNights ? now : (dusk?.dead ?? (next ? dawn : now));
		const log = logs[number];
		const of = (kind: 'execution' | 'exile') =>
			log.entries.flatMap((e) => (e.kind === kind ? [e.seatId] : []));
		const [executed, exiled] = [of('execution'), of('exile')];
		stages.push({
			kind: 'day',
			number,
			nominations: nominations(log, votes, at),
			executed: executed.map(at),
			exiled: exiled.map(at),
			...changes(dawn, ended, [...executed, ...exiled])
		});
		if (withNights && next)
			stages.push({
				kind: 'night',
				number: gameNightNumber({ script: game.script, pastDays: logs.slice(0, number) }),
				...changes(ended, next)
			});
	});
	return { seats, stages };
}

function nominations(
	log: DayLog,
	votes: ReadonlyMap<DayEntryId, TownVote>,
	at: (id: SeatId) => SeatIndex
): PublicNomination[] {
	// The day's log with only the table's own count in it, so what came of each vote is worked
	// out from what everyone saw.
	const seen: DayLog = {
		...log,
		entries: log.entries.flatMap((entry): DayLog['entries'] => {
			if (entry.kind !== 'nomination') return entry.kind === 'execution' ? [entry] : [];
			const { votes: counted, ...rest } = entry;
			const vote = counted && votes.get(entry.entryId);
			if (!vote || 'secret' in vote) return [rest];
			const { hands: voters, count, needed } = vote;
			return [{ ...rest, votes: { voters, count, ...(needed === undefined ? {} : { needed }) } }];
		})
	};
	return nominationLog(seen).flatMap((logged): PublicNomination[] => {
		if (!logged.nominee) return [];
		const recorded = log.entries.find((e) => e.entryId === logged.entryId);
		const counted = recorded?.kind === 'nomination' && recorded.votes;
		const vote = counted ? votes.get(logged.entryId) : undefined;
		return [
			{
				...(logged.nominator === undefined ? {} : { by: at(logged.nominator) }),
				of: at(logged.nominee),
				...(vote && 'secret' in vote ? { secret: true as const } : {}),
				...(vote && 'hands' in vote
					? {
							votes: {
								hands: vote.hands.map(at),
								count: vote.count,
								...(vote.needed === undefined ? {} : { needed: vote.needed })
							}
						}
					: {}),
				...(logged.result ? { result: logged.result } : {})
			}
		];
	});
}
