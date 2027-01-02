/** Whose hand the host may give to whom at the open table (core/open-table/hands.ts). */
import type { HandGiven } from '../src/lib/core/open-table/hands.ts';
import { onTable, type Size } from '../src/lib/core/open-table/pieces.ts';
import { numberedNames } from '../src/lib/core/sync/room-names.ts';
import type { GiveHandMessage } from '../src/lib/core/sync/room-table.ts';
import type { RoomState } from '../src/lib/core/sync/room.ts';

/** None when its owner is here, or whoever is to get it isn't. */
export function handToGive(
	message: GiveHandMessage,
	room: RoomState,
	present: ReadonlySet<string>,
	size: Size
): HandGiven | undefined {
	const { from } = message;
	const numbered = numberedNames(room, present);
	const person = (member: unknown) => {
		const found = room.members.find((m) => m.memberId === member);
		if (!found?.name) return undefined;
		return { member: found.memberId, name: numbered[found.memberId] ?? found.name };
	};
	const by = person(room.lobby?.runner)?.name;
	if (!by || typeof from !== 'string' || present.has(from)) return undefined;
	const given = { by, from: person(from) ?? { member: from } };
	if ('to' in message) {
		const to = person(message.to);
		return to && present.has(to.member) ? { ...given, to } : undefined;
	}
	const { x, y } = message;
	if (!Number.isFinite(x) || !Number.isFinite(y)) return undefined;
	return { ...given, to: onTable(x as number, y as number, size) };
}
