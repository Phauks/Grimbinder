/*
 * The names a player may pick on the bag draw's reveal (Trevor, 2026-12-04, look G): the
 * room's phones and the open seats' names, as faces to tap instead of a name to type.
 */
import type { RoomMember } from '#lib/core/sync/room.ts';

export interface NameChoice {
	/** The phone's member id, or `seat:` and the name for a seat's name with no phone. */
	key: string;
	/** Undefined for a phone that gave no name yet: it can't be picked, phones sit by name. */
	name?: string;
	/** The phone behind the name; none for a seat's name with no phone at the table. */
	member?: RoomMember;
	/** Another phone at this game gave the same name. */
	sameName: boolean;
}

const fold = (name: string) => name.toLocaleLowerCase();

/**
 * The open seats' names first (Trevor, 2026-11-16: the player drawing may be any of them),
 * then the named phones, then the phones with no name. A seat's name a phone here also gave
 * is that phone, with its picture. Phones whose name is on another seat (`taken`) are left out, and so are seat names a phone
 * here already has, as that phone is the one to pick.
 */
export function nameChoices(
	seatNames: readonly string[],
	phones: readonly RoomMember[],
	taken: readonly string[],
	sameName: readonly string[]
): NameChoice[] {
	const used = new Set(taken.map(fold));
	const open = phones.filter((m) => m.name === undefined || !used.has(fold(m.name)));
	const named = open.filter((m) => m.name !== undefined);
	const seats = seatNames.filter(
		(n, i) =>
			n.trim() !== '' && seatNames.findIndex((m) => fold(m) === fold(n)) === i && !used.has(fold(n))
	);
	const phoneOf = (name: string) => named.find((m) => fold(m.name!) === fold(name));
	const phone = (m: RoomMember): NameChoice => ({
		key: m.memberId,
		name: m.name,
		member: m,
		sameName: sameName.includes(m.memberId)
	});
	const seatChoices = seats.map((name): NameChoice => {
		const m = phoneOf(name);
		return m ? phone(m) : { key: `seat:${name}`, name, sameName: false };
	});
	const listed = new Set(seatChoices.map((c) => c.key));
	return [
		...seatChoices,
		...named.filter((m) => !listed.has(m.memberId)).map(phone),
		...open.filter((m) => m.name === undefined).map(phone)
	];
}

/**
 * Each name more than one phone at this game gave, with how many gave it, for the warnings
 * line; seated phones count too. The Storyteller sees the later ones numbered (John, John 2),
 * so a numbered name counts under the name it numbers.
 */
export function sharedNames(
	members: readonly RoomMember[],
	sameName: readonly string[]
): { name: string; count: number }[] {
	const names = members.flatMap((m) =>
		m.name !== undefined && sameName.includes(m.memberId) ? [m.name] : []
	);
	const given = new Set(names.map(fold));
	const groups = new Map<string, { name: string; count: number }>();
	for (const name of names) {
		const numbered = /^(.*) \d+$/.exec(name)?.[1];
		const base = numbered !== undefined && given.has(fold(numbered)) ? numbered : name;
		const group = groups.get(fold(base));
		if (group) group.count++;
		else groups.set(fold(base), { name: base, count: 1 });
	}
	return [...groups.values()];
}
