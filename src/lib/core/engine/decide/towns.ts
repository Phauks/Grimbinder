import type { Seat } from '#lib/core/model/index.ts';
import type { GameEvent } from '../events.ts';
import { MAX_SEATS, refuse, seatOf, type Deciders } from './shared.ts';

/**
 * Players move between the towns of a game (plan M246). One command in each town, so Undo takes
 * back a town's whole part of it.
 */
export const TOWNS_DECIDERS: Deciders<'MoveBetweenTowns'> = {
	MoveBetweenTowns(game, command, ctx) {
		const left = new Set(command.left.map((id) => seatOf(game, id).seatId));
		const came = [...command.came].sort((a, b) => a.position - b.position);
		const stay = game.seating.filter((id) => !left.has(id));
		if (stay.length + came.length > MAX_SEATS)
			refuse('invalid-player-count', `a game has at most ${MAX_SEATS} seats`);
		const ids = new Set(stay);
		const events = [...left].map((seatId): GameEvent => ({ type: 'SeatRemoved', seatId }));
		for (const [i, { seat, position }] of came.entries()) {
			if (ids.has(seat.seatId)) refuse('same-seat', `seat ${seat.seatId} is already here`);
			if (!Number.isInteger(position) || position < 0 || position > stay.length + i)
				refuse('invalid-position', `position must be from 0 to ${stay.length + i}`);
			ids.add(seat.seatId);
		}
		for (const { seat, position } of came) events.push(...arrives(seat, position));
		return events;

		/** The seat as it was in the other town. Tokens of its character on others stayed there. */
		function arrives(seat: Seat, position: number): GameEvent[] {
			const { seatId, playerName, characterId, alignment, avatar, frame } = seat;
			const out: GameEvent[] = [
				{
					type: 'SeatAdded',
					seatId,
					position,
					...(playerName && { playerName }),
					...(seat.notInPlay && { notInPlay: true }),
					...(seat.late && { late: true })
				}
			];
			if (characterId !== undefined)
				out.push({
					type: 'CharacterAssigned',
					seatId,
					characterId,
					...(alignment && { alignment }),
					...(seat.changedBy && { by: seat.changedBy.via })
				});
			if (avatar || frame) out.push({ type: 'SeatLookSet', seatId, avatar, frame });
			for (const { via, characterId } of seat.abilities ?? [])
				out.push(
					via
						? { type: 'HeldAbilitySet', seatId, via, characterId }
						: { type: 'AbilityGiven', seatId, ability: { characterId } }
				);
			for (const words of seat.customAbilities ?? [])
				out.push({ type: 'AbilityGiven', seatId, ability: { text: words } });
			for (const note of seat.notes ?? []) out.push({ type: 'SeatNoteSaved', seatId, note });
			for (const override of seat.overrides) out.push({ type: 'OverrideSet', seatId, override });
			for (const [stat, value] of Object.entries(seat.stats ?? {}))
				out.push({ type: 'StatSet', seatId, stat, value });
			if (seat.voteTokens) out.push({ type: 'VoteTokensSet', seatId, count: seat.voteTokens });
			for (const { ownerSeatId, ...reminder } of seat.reminders)
				out.push({
					type: 'ReminderAdded',
					seatId,
					reminder: {
						...reminder,
						reminderId: ctx.newId(),
						...(ownerSeatId && ids.has(ownerSeatId) && { ownerSeatId })
					}
				});
			return out;
		}
	}
};
