/**
 * The checks that every game the app runs asks in the same way, as forms (`entry-forms.ts`): one
 * thing the whole table or one seat sees, who won, and what a table of some size is dealt. Each
 * kind of game gives its own probe, and the names of its own questions.
 */
import { isObject } from '#lib/core/data/validate.ts';
import { field, type EntryField, type EntryForm } from './entry-forms.ts';

const seat = field('seat', 'seat');

/** A seat as a free-form value names it, and read back from one. */
export const seatText = (ref: unknown) => `@${String(ref)}`;
export function seatRef(text: unknown): number | string | undefined {
	const ref = typeof text === 'string' && text.startsWith('@') ? text.slice(1) : undefined;
	return ref !== undefined && /^\d+$/.test(ref) ? Number(ref) : ref;
}

/** A check of one thing the whole table sees. */
export const seesAt = (probe: string, at: string, what: EntryField): EntryForm => ({
	fields: [what],
	cast: true,
	write: (v) => ({ probe, at, is: v[what.key] }),
	read: ({ is }) => ({ [what.key]: is })
});

/** A check of one thing one seat sees. */
export const seatSees = (probe: string, at: string, what: EntryField): EntryForm => ({
	fields: [seat, what],
	cast: true,
	write: (v) => ({ probe, seat: v.seat, at, is: v[what.key] }),
	read: ({ seat: of, is }) => ({ seat: of, [what.key]: is })
});

/** A check that what the table sees there is a seat. */
export const seatIs = (probe: string, at: string): EntryForm => ({
	fields: [seat],
	cast: true,
	write: (v) => ({ probe, at, is: seatText(v.seat) }),
	read: ({ is }) => ({ seat: seatRef(is) })
});

/** A check that a list of seats has one in it: a probe's whole answer, or a part of it. */
export const listsSeat = (probe: string, at?: string): EntryForm => ({
	fields: [seat],
	cast: true,
	write: (v) => ({ probe, ...(at ? { at } : {}), includes: seatText(v.seat) }),
	read: ({ includes }) => ({ seat: seatRef(includes) })
});

/** A check of a seat's points, which the table sees in seat order. */
export const hasPoints = (probe: string): EntryForm => ({
	fields: [seat, field('count', 'number')],
	cast: true,
	write: (v) => ({ probe, at: `points.${seatText(v.seat)}`, is: v.count }),
	read: ({ at, is }) => ({ seat: seatRef(String(at).replace(/^points\./, '')), count: is })
});

/** A check of how many of one role a table of some size is dealt. */
export const dealsRole = (probe: string): EntryForm => ({
	fields: [field('players', 'players'), field('count', 'number'), field('type', 'type')],
	cast: false,
	write: (v) => ({ probe, players: v.players, matches: { [String(v.type)]: v.count } }),
	read: ({ players, matches }) => {
		const [type, count] = Object.entries(isObject(matches) ? matches : {})[0] ?? [];
		return { players, type, count };
	}
});

/** A check of whether a table of some size can play. */
export const canPlay = (probe: string): EntryForm => ({
	fields: [field('players', 'players'), field('can', 'boolean')],
	cast: false,
	write: (v) => ({ probe, players: v.players, is: v.can }),
	read: ({ players, is }) => ({ players, can: is })
});
