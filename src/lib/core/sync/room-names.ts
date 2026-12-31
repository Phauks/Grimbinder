/**
 * Players may give the same name (Trevor, 2026-10-27: "shouldn't refuse"). Until one of them
 * changes it, the Storyteller sees the later ones numbered in join order (John, John 2), so
 * every name list, and every seat a phone sits in by name, tells them apart.
 */
import type { RoomMember, RoomState } from './room.ts';

/** A name as the room compares it with others: any case or spacing. */
export const nameKey = (name: string) => name.replace(/\s+/g, ' ').trim().toLocaleLowerCase();

/**
 * The numbered name of each member whose name another member already has, by member id, in
 * join order with seated players first. Only the phones at this game count: connected now
 * (`present`), or connected during it.
 */
export function numberedNames(
	room: RoomState,
	present?: ReadonlySet<string>
): Record<string, string> {
	const atGame = namedAtGame(room, present);
	// A seated player keeps their name: a phone coming back later never renames their seat.
	atGame.sort((a, b) => Number(a.seatId === undefined) - Number(b.seatId === undefined));
	const used = new Set(atGame.map((m) => nameKey(m.name!)));
	const seen = new Set<string>();
	const out: Record<string, string> = {};
	for (const m of atGame) {
		const name = m.name!;
		if (!seen.has(nameKey(name))) {
			seen.add(nameKey(name));
			continue;
		}
		let n = 2;
		while (used.has(nameKey(`${name} ${n}`))) n++;
		const label = `${name} ${n}`;
		used.add(nameKey(label));
		out[m.memberId] = label;
	}
	return out;
}

/** The members as the Storyteller sees them: shared names numbered. */
export function withNumberedNames(room: RoomState, present?: ReadonlySet<string>): RoomMember[] {
	const numbered = numberedNames(room, present);
	return room.members.map((m) => (numbered[m.memberId] ? { ...m, name: numbered[m.memberId] } : m));
}

/**
 * The members at this game whose name another phone there also gave, the first of them too,
 * by member id: the bag draw's names warn about them (Trevor, 2026-12-03: "some sort of
 * warning ... when two players have identical screen names").
 */
export function sameNameIds(room: RoomState, present?: ReadonlySet<string>): string[] {
	const atGame = namedAtGame(room, present);
	const count = new Map<string, number>();
	for (const m of atGame) count.set(nameKey(m.name!), (count.get(nameKey(m.name!)) ?? 0) + 1);
	return atGame.flatMap((m) => ((count.get(nameKey(m.name!)) ?? 0) > 1 ? [m.memberId] : []));
}

/**
 * The named phones at this game: connected now (`present`), or connected during it. One from an
 * earlier game that only holds a seat by its name leaves that name to the phone that is here.
 */
function namedAtGame(room: RoomState, present?: ReadonlySet<string>): RoomMember[] {
	return room.members.filter(
		(m) => m.name !== undefined && (!present || present.has(m.memberId) || m.game === room.gameId)
	);
}
