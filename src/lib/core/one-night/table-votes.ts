/**
 * What both One Night games share on each player's own device (core/party): the names the room
 * gives the seats, everyone's vote, and the day clock as a phone shows it.
 */
import { clockLeft, type RoundClock } from '../word-games/table.ts';

/** The room's names as seats: trimmed, a blank one numbered, a repeated one numbered after it. */
export function seatNames(names: readonly string[]): string[] {
	const seen = new Set<string>();
	return names.map((raw, seat) => {
		const base = raw.trim() || String(seat + 1);
		let name = base;
		for (let n = 2; seen.has(name.toLowerCase()); n++) name = `${base} ${n}`;
		seen.add(name.toLowerCase());
		return name;
	});
}

/**
 * Everyone tied for the most votes, once every seat has voted. With `moreThanOne`, no one when
 * no player got more than one vote (One Night's rule); without it, everyone tied, however few
 * (Cheese Thief: every card is shown when each player has one vote).
 */
export function mostVoted(
	votes: readonly (number | null)[],
	moreThanOne: boolean
): number[] | undefined {
	if (votes.some((v) => v === null)) return undefined;
	const counts = votes.map((_, seat) => votes.filter((v) => v === seat).length);
	const top = Math.max(...counts);
	if (moreThanOne && top < 2) return [];
	return counts.flatMap((c, seat) => (c === top ? [seat] : []));
}

/** A vote is for another seat: no one votes for themselves (both rulebooks: "another player"). */
export const fairVote = (players: number, by: number, target: unknown): target is number =>
	Number.isInteger(target) &&
	(target as number) >= 0 &&
	(target as number) < players &&
	target !== by;

/** The day clock as the table sees it: time left as the view is made, and whether it runs. */
export interface ClockView {
	left: number;
	running: boolean;
}

export const clockView = (clock: RoundClock | undefined, now: number): ClockView | undefined =>
	clock && { left: clockLeft(clock, now), running: clock.since !== undefined };

/** A list of whole numbers, no longer than `most`. */
export const isPlaces = (v: unknown, most: number): v is number[] =>
	Array.isArray(v) && v.length <= most && v.every((x) => Number.isInteger(x));
