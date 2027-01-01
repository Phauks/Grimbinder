/**
 * How large a face shown big can be, and how many people a call on someone's own computer has the
 * upload for (plan M197). The program sends each person everyone else's voice and small picture,
 * and one large picture; the rates are ours, measured with 13 simulated people (10.6 Mbps in
 * 480p, 15.5 in 720p) and, for 1080p, from one camera (2026-12-27).
 */

/** The lines of a large picture. 1080 only on someone's own computer (Trevor, 2026-12-27). */
export type Lines = 480 | 720 | 1080;
/** Largest first. */
export const LINES: readonly Lines[] = [1080, 720, 480];

/** Mbps for one person's voice and small picture, sent to one other person. */
const EACH = 0.046;
/** Mbps for the large picture each person has open. */
const LARGE: Record<Lines, number> = { 1080: 1.26, 720: 0.635, 480: 0.265 };
/** Mbps one device sends at most: its voice, its small picture while it talks, and a large one. */
export const OWN_UPLOAD: Record<Lines, number> = {
	1080: LARGE[1080] + 0.11,
	720: LARGE[720] + 0.11,
	480: LARGE[480] + 0.11
};
/** The share of the upload a call may take; past it, everything it sends arrives late. */
export const UPLOAD_SHARE = 0.85;
/** The most people counted to: a full game with its Storyteller and a few watching. */
const MOST = 25;

/** Mbps one of `people` receives: everyone else, and one face shown big. */
export const downloadFor = (people: number, lines: Lines): number =>
	(people - 1) * EACH + LARGE[lines];

/**
 * Mbps of internet that a call of `people` takes from the computer it runs on. What goes to the
 * `near` ones, on its own network or itself, never leaves the house.
 */
export const uploadFor = (people: number, lines: Lines, near = 0): number =>
	Math.max(0, people - near) * downloadFor(people, lines);

/**
 * Mbps that computer receives: everyone's voice and small picture, and everyone's large one when
 * each person shows a different face big, the most there can be. Worked out, never measured.
 */
export const hostDownloadFor = (people: number, lines: Lines): number =>
	people * (EACH + LARGE[lines]);

/** A need in Mbps as it is shown: up to the next half, or whole past 3, so it is never too little. */
export const shownNeed = (mbps: number): number =>
	mbps > 3 ? Math.ceil(mbps) : Math.ceil(mbps * 2) / 2;

const carries = (up: number, people: number, lines: Lines, near: number): boolean =>
	uploadFor(people, lines, near) <= up * UPLOAD_SHARE;

/** The most people, up to 25 and `near` of them on its network, whose call `up` Mbps carries. */
export function peopleFor(up: number, lines: Lines, near = 0): number {
	let people = 0;
	while (people < MOST && carries(up, people + 1, lines, near)) people++;
	return people;
}

/** The largest picture `up` Mbps carries for `people`: the smallest when it carries none well. */
export const linesFor = (up: number, people: number, near = 0): Lines =>
	LINES.find((lines) => carries(up, people, lines, near)) ?? 480;
