/** A finished game's record as achievements read it: only what a set may ask about. */
import type { SeatId } from '#lib/core/model/index.ts';
import { playerCount, type GameRecord, type RecordCharacter } from '#lib/core/stats/index.ts';
import type { TakenPart } from './types.ts';

const same = (a: RecordCharacter, b: RecordCharacter) =>
	a.characterId === b.characterId && a.alignment === b.alignment;

/**
 * The game as the player of `seatId` took part in it, or as its Storyteller did with none. A
 * character or alignment the seat was changed to counts as much as the one it started with
 * (Trevor, 2026-10-27).
 */
export function takenPart(record: GameRecord, seatId?: SeatId): TakenPart {
	const seat = record.seats.find((s) => s.seatId === seatId);
	const held = [seat?.start, ...(seat?.held ?? []), seat?.end]
		.filter((c) => c !== undefined)
		.filter((c, i, all) => !i || !same(c, all[i - 1]));
	const inPlay = record.seats.flatMap((s) => [s.start?.characterId, s.end?.characterId]);
	const types = held.map((c) => record.characters[c.characterId]?.type);
	return {
		gameId: record.gameId,
		game: record.game,
		endedAt: record.endedAt,
		...(record.winner ? { winner: record.winner } : {}),
		...(record.endReason ? { endReason: record.endReason } : {}),
		days: record.days,
		players: playerCount(record),
		finalThree: record.finalThree,
		ruleCharacters: record.ruleCharacters,
		inPlay: [...new Set(inPlay.filter((id) => id !== undefined))],
		...(seatId === undefined
			? {}
			: {
					seat: {
						held,
						types: [...new Set(types.filter((type) => type !== undefined))],
						...(seat?.end?.alignment ? { team: seat.end.alignment } : {})
					}
				})
	};
}
