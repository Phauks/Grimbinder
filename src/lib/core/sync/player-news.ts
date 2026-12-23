/**
 * What changed for a player since the room's last word, for a screen reader to say: their phone
 * shows a death as a grey seat and the timer as a moving sun, with no words. Only what the
 * phone already shows (the room's public state, public-projection.ts); the first word from a
 * room, and a new game's, is where things stand and not news.
 */
import type { PlayerName } from '#lib/core/data/index.ts';
import type { SeatId } from '#lib/core/model/index.ts';
import type { PlayersPhase } from '#lib/core/rules/game-phase.ts';

export interface PlayerFacts {
	gameId?: string;
	phase?: PlayersPhase;
	seats: readonly {
		seatId: SeatId;
		seatNumber: number;
		playerName?: PlayerName;
		dead: boolean;
	}[];
	/** The day's timer is running, where the Storyteller shows it. */
	running: boolean;
}

export type PlayerNews =
	| { kind: 'phase'; phase: PlayersPhase }
	| { kind: 'died' | 'alive'; seatId: SeatId; seatNumber: number; playerName?: PlayerName }
	| { kind: 'timer' };

export function playerNews(before: PlayerFacts | undefined, now: PlayerFacts): PlayerNews[] {
	if (!before || before.gameId !== now.gameId) return [];
	const news: PlayerNews[] = [];
	const { phase } = now;
	if (
		phase &&
		before.phase &&
		(phase.kind !== before.phase.kind || numberOf(phase) !== numberOf(before.phase))
	)
		news.push({ kind: 'phase', phase });
	const was = new Map(before.seats.map((seat) => [seat.seatId, seat.dead]));
	for (const { seatId, seatNumber, playerName, dead } of now.seats) {
		const wasDead = was.get(seatId);
		if (wasDead === undefined || wasDead === dead) continue;
		news.push({
			kind: dead ? 'died' : 'alive',
			seatId,
			seatNumber,
			...(playerName ? { playerName } : {})
		});
	}
	if (now.running && !before.running) news.push({ kind: 'timer' });
	return news;
}

const numberOf = (phase: PlayersPhase) => ('number' in phase ? phase.number : undefined);
