/**
 * The word over the seat of someone who supports the app or has Pro, or whom a code gave one
 * (core/profile/plan-mark.ts).
 * Their device only asks for it to be shown; the room server asks their account which it is
 * (worker/room-marks.ts). It reaches the people their flags do (room-flags.ts): those playing,
 * and never a spectator or a shared screen.
 */
import type { SeatId } from '../model/index.ts';
import { parseMarkAsked, type MarkAsked, type PlanMark } from '../profile/plan-mark.ts';
import type { RoomMember, RoomState } from './room.ts';
import { STORYTELLER } from './room-voice.ts';

/** The marks at the table, for a seated player's device. */
export interface TableMarks {
	seats: Partial<Record<SeatId, PlanMark>>;
	storyteller?: PlanMark;
}

/** The table's marks as `me` may see them; undefined for a spectator, or when nobody shows one. */
export function tableMarks(
	room: RoomState,
	me: Pick<RoomMember, 'seatId'>
): TableMarks | undefined {
	if (me.seatId === undefined) return undefined;
	const seats: TableMarks['seats'] = {};
	for (const { seatId, mark } of room.members) if (seatId && mark) seats[seatId] = mark;
	const storyteller = room.storytellerMark;
	if (!storyteller && !Object.keys(seats).length) return undefined;
	return { seats, ...(storyteller ? { storyteller } : {}) };
}

/** Whether the Storyteller's device asks for theirs; turned off, it goes at once. */
export function withStorytellerShowMark(room: RoomState, raw: unknown): RoomState {
	const asked = parseMarkAsked(raw);
	if (asked)
		return room.storytellerShowMark === asked ? room : { ...room, storytellerShowMark: asked };
	const { storytellerShowMark: _asked, storytellerMark: _was, ...rest } = room;
	void [_asked, _was];
	return rest;
}

/** Who asks for which of theirs to be shown, by member id and `STORYTELLER`. */
export function marksAsked({ storytellerShowMark, members }: RoomState): Map<string, MarkAsked> {
	const asked = new Map<string, MarkAsked>();
	if (storytellerShowMark) asked.set(STORYTELLER, storytellerShowMark);
	for (const { memberId, showMark } of members) if (showMark) asked.set(memberId, showMark);
	return asked;
}

/**
 * The room once the accounts have answered; the same room when nothing changed. Only for someone
 * who still asks, since they may have turned it off meanwhile.
 */
export function withMarks(
	room: RoomState,
	answers: ReadonlyMap<string, PlanMark | undefined>
): RoomState {
	let next = room;
	if (room.storytellerShowMark && answers.has(STORYTELLER)) {
		const mark = answers.get(STORYTELLER);
		if (mark !== room.storytellerMark) {
			const { storytellerMark: _was, ...rest } = room;
			void _was;
			next = mark ? { ...rest, storytellerMark: mark } : rest;
		}
	}
	const changes = ({ memberId, showMark, mark }: RoomMember) =>
		showMark && answers.has(memberId) && answers.get(memberId) !== mark;
	if (!room.members.some(changes)) return next;
	return {
		...next,
		members: next.members.map((member) => {
			if (!changes(member)) return member;
			const { mark: _was, ...rest } = member;
			void _was;
			const mark = answers.get(member.memberId);
			return mark ? { ...rest, mark } : rest;
		})
	};
}
