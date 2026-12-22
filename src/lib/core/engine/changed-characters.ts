/**
 * Players whose character changed since dawn, from the game's log, so the night order can
 * wake each of them to learn it (the audit in /mnt/project-files/character-changes, Trevor
 * 2026-10-19: "go ahead on character changes"). Abilities that change a character tell the
 * player: the new Imp is woken and shown the Imp token
 * (https://wiki.bloodontheclocktower.com/Imp), as is a player the Pit-Hag changes
 * (https://wiki.bloodontheclocktower.com/Pit-Hag).
 *
 * The game at the most recent New day is compared with the game now, seat by seat, so a
 * change undone or changed back is not listed. Before any New day nothing is listed: the
 * first night's tokens are still being set up.
 */
import type { CharacterId } from '#lib/core/data/types.ts';
import type { Game, SeatId } from '#lib/core/model/types.ts';
import { replay, type GameLog } from './log.ts';
import { appliedEntries } from './applied-entries.ts';
import { dawnPlaces } from '#lib/core/rules/dawns.ts';

export interface CharacterChange {
	seatId: SeatId;
	/** The character the seat held at dawn. */
	from: CharacterId;
	/** The character it holds now. */
	characterId: CharacterId;
	/**
	 * The character whose ability made the last change (`AssignCharacter.by`), when one did:
	 * its own night step may already wake the player to learn it (the Imp's star pass).
	 */
	by?: CharacterId;
}

/** The place of the most recent New day in `entries`, or -1 before the first one. */
const lastDawn = (entries: ReturnType<typeof appliedEntries>): number =>
	dawnPlaces(entries.map((e) => e.events)).at(-1) ?? -1;

/** The game at the most recent New day, or undefined before the first one. */
function atDawn(log: GameLog): Game | undefined {
	const applied = appliedEntries(log);
	const dawn = lastDawn(applied);
	return dawn < 0 ? undefined : replay({ entries: applied, cursor: dawn + 1 });
}

/** Seats that held a character at dawn and hold a different one now, in seating order. */
export function changedCharacters(log: GameLog, game: Game): CharacterChange[] {
	const before = atDawn(log);
	if (!before) return [];
	const since = appliedEntries(log);
	const dawn = lastDawn(since);
	return game.seating.flatMap((seatId) => {
		const from = before.seats[seatId]?.characterId;
		const now = game.seats[seatId]?.characterId;
		if (!from || !now || from === now) return [];
		const assigned = since
			.slice(dawn + 1)
			.flatMap((e) => e.events)
			.findLast((ev) => ev.type === 'CharacterAssigned' && ev.seatId === seatId);
		const by = assigned?.type === 'CharacterAssigned' ? assigned.by : undefined;
		return [{ seatId, from, characterId: now, ...(by ? { by } : {}) }];
	});
}

/**
 * Players alive at the most recent New day and dead now, in seating order: who "died today"
 * for abilities such as the Godfather's (https://wiki.bloodontheclocktower.com/Godfather),
 * however they died (executed, or killed by day by the Slayer, the Tinker...). Before any
 * New day nothing is listed.
 */
export function diedToday(log: GameLog, game: Game): SeatId[] {
	const before = atDawn(log);
	if (!before) return [];
	return game.seating.filter((s) => before.seats[s]?.dead === false && game.seats[s]?.dead);
}
