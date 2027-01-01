/**
 * The moments of a streamed game worth finding again in its video (plan M227): a night or day
 * begins, someone dies, a nomination comes to a vote. Read off what the stream's page shows, so
 * nothing marked says more than viewers saw.
 */
import type { PlayersPhase } from '../rules/game-phase.ts';
import type { StreamGame } from '../stream/stream-protocol.ts';

type Seat = StreamGame['seats'][number];
export type GameMoment =
	| { kind: 'phase'; now: { kind: 'night' | 'day'; number: number } }
	| { kind: 'death' | 'vote'; seat: Seat };

/** What happened from `last` to `next`; nothing as a device first hears of the game. */
export function momentsBetween(last: StreamGame | undefined, next: StreamGame): GameMoment[] {
	if (!last) return [];
	const moments: GameMoment[] = [];
	const { now } = next;
	if (
		(now?.kind === 'night' || now?.kind === 'day') &&
		// Back from Town square is the same day.
		!(last.now && last.now.kind !== 'setup' && stage(last.now) === stage(now))
	)
		moments.push({ kind: 'phase', now: { kind: now.kind, number: now.number } });
	for (const seat of next.seats)
		if (seat.dead && last.seats.some((s) => s.seatId === seat.seatId && !s.dead))
			moments.push({ kind: 'death', seat });
	const nominee =
		next.vote?.nominee !== last.vote?.nominee &&
		next.seats.find((s) => s.seatId === next.vote?.nominee);
	if (nominee) moments.push({ kind: 'vote', seat: nominee });
	return moments;
}

const stage = (now: Exclude<PlayersPhase, { kind: 'setup' }>): string =>
	`${now.kind === 'night' ? 'night' : 'day'} ${now.number}`;
