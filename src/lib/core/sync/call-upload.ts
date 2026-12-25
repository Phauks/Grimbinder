/**
 * How many people a call on the Storyteller's own computer has the upload for (plan M197). The
 * program sends each person everyone else's voice and small picture, and one large picture; the
 * rates are ours, measured with 13 simulated people (10.6 Mbps, 15.5 with HD).
 */

/** Mbps for one person's voice and small picture, sent to one other person. */
const EACH = 0.046;
/** Mbps for the large picture each person has open. */
const LARGE = { hd: 0.635, plain: 0.265 };
/** The share of the upload a call may take; past it, everything it sends arrives late. */
export const UPLOAD_SHARE = 0.85;
/** The most people counted to: a full game with its Storyteller and a few watching. */
const MOST = 25;

/** Mbps that a call of `people` takes. */
export const uploadFor = (people: number, hd: boolean): number =>
	people * ((people - 1) * EACH + (hd ? LARGE.hd : LARGE.plain));

/** The most people, up to 25, whose call `up` Mbps carries. */
export function peopleFor(up: number, hd: boolean): number {
	let people = 0;
	while (people < MOST && uploadFor(people + 1, hd) <= up * UPLOAD_SHARE) people++;
	return people;
}
