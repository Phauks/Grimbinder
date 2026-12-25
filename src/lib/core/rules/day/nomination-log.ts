/**
 * A day's nominations as the Storyteller looks back at them (Trevor, 2026-12-22: "Make sure
 * Storyteller has vote and nomination log"): who nominated whom, who voted, how many votes it
 * had and needed, and what came of it. Read from the day's log alone, so a past day reads as it
 * was, however the table has changed since.
 */
import type { DayEntryId, DayLog, SeatId } from '#lib/core/model/types.ts';

/**
 * What a counted vote did: put them `on-the-block`, where the most votes had no lead (`tied`,
 * nobody is), or `short` of the votes needed or of an earlier nominee's. `passed`: on the
 * block until a later nominee had as many or more. `executed` once they were, counted or not.
 */
export type NominationResult = 'on-the-block' | 'tied' | 'short' | 'passed' | 'executed';

export interface LoggedNomination {
	entryId: DayEntryId;
	/** Absent when the Storyteller nominated (the Bishop). */
	nominator?: SeatId;
	/** Absent when the Storyteller was nominated, whose votes the log doesn't keep. */
	nominee?: SeatId;
	/** Absent until its votes are recorded. */
	votes?: {
		voters: SeatId[];
		/** The voters who spent a ghost vote on it. */
		ghostVotes: SeatId[];
		count: number;
		needed?: number;
	};
	result?: NominationResult;
}

/** Whether one of `seats` made the nomination, was nominated or voted; with none named, always. */
export function nominationBy(
	{ nominator, nominee, votes }: LoggedNomination,
	seats: readonly SeatId[]
): boolean {
	const names: (SeatId | undefined)[] = [nominator, nominee, ...(votes?.voters ?? [])];
	return seats.length === 0 || seats.some((id) => names.includes(id));
}

/** A nomination as its vote left it, in the Storyteller's log or the one the town saw. */
interface Counted {
	votes?: { count: number; needed?: number };
	result?: NominationResult;
}

/** The one of a day's nominations whose nominee is on the block, if any. */
export function onTheBlock<N extends Counted>(log: readonly N[]): N | undefined {
	return log.findLast((n) => n.result === 'on-the-block');
}

/**
 * What a nomination's own votes came to against the rest of its day, wherever it stands in the
 * log (one changed later keeps its place), and the one that was on the block without it. None
 * without votes, or with no number to reach.
 */
export function voteOutcome<N extends Counted>(
	log: readonly N[],
	nomination: N
): { result: 'on-the-block' | 'tied' | 'short'; before?: N } | undefined {
	const { count, needed } = nomination.votes ?? {};
	if (count === undefined || needed === undefined) return undefined;
	const enough = log.filter(
		({ votes }) => votes?.needed !== undefined && votes.count >= votes.needed
	);
	const rivals = enough.filter((n) => n !== nomination);
	const most = Math.max(0, ...rivals.map((n) => n.votes!.count));
	const leaders = rivals.filter((n) => n.votes!.count === most);
	const [before] = leaders.length === 1 && leaders[0].result !== 'executed' ? leaders : [];
	const short = count < needed || count < most;
	const result = short ? 'short' : count === most ? 'tied' : 'on-the-block';
	return { result, ...(before ? { before } : {}) };
}

export function nominationLog(day: DayLog): LoggedNomination[] {
	const log: LoggedNomination[] = [];
	/** The nominee on the block so far, and the most votes any has had. */
	let block: LoggedNomination | undefined;
	let most = 0;
	/** Executed for it: whoever was on the block, or whose votes nobody recorded. */
	const executed = (nominee: SeatId | undefined) => {
		const nomination = log.findLast((n) => n.nominee === nominee);
		if (nomination && (!nomination.result || nomination.result === 'on-the-block'))
			nomination.result = 'executed';
	};
	for (const entry of day.entries) {
		if (entry.kind === 'execution') executed(entry.seatId);
		if (entry.kind === 'storyteller-execution') executed(undefined);
		if (entry.kind === 'storyteller-nomination')
			log.push({ entryId: entry.entryId, nominator: entry.nominator });
		if (entry.kind !== 'nomination') continue;
		const { entryId, nominator, nominee, votes } = entry;
		const logged: LoggedNomination = {
			entryId,
			...(nominator === undefined ? {} : { nominator }),
			nominee
		};
		log.push(logged);
		if (!votes) continue;
		const { voters, ghostVotes = [], needed } = votes;
		const count = votes.count ?? voters.length;
		logged.votes = { voters, ghostVotes, count, ...(needed === undefined ? {} : { needed }) };
		if (needed === undefined) continue;
		if (count < needed || count < most) {
			logged.result = 'short';
			continue;
		}
		if (block?.result === 'on-the-block') block.result = 'passed';
		logged.result = count === most ? 'tied' : 'on-the-block';
		block = count === most ? undefined : logged;
		most = count;
	}
	return log;
}
