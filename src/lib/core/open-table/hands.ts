/**
 * Whole hands at the open table: collected (play.ts), and the hand of someone who isn't there,
 * which the host gives to someone else or puts on the table (Trevor, 2027-01-02, picked "Only the
 * host"). It also helps someone who came back on another device.
 */
import type { OpenTable, TableChange, TableDone } from './acts.ts';
import { cutOf, MAX_PILE, onTable, sizeOfPiece, type Piece, type Size } from './pieces.ts';

/** What the room server gives the table for an act: ids, the time and chance. */
export interface TableChance {
	id: () => string;
	now: number;
	random: () => number;
}

export function shuffled<T>(items: readonly T[], random: () => number): T[] {
	const out = [...items];
	for (let i = out.length - 1; i > 0; i--) {
		const j = Math.floor(random() * (i + 1));
		[out[i], out[j]] = [out[j], out[i]];
	}
	return out;
}

/** What was held, shuffled face down from this place on: piles for the cards, then the tokens. */
export function pilesOf(
	held: readonly Piece[],
	{ x, y, z, table }: { x: number; y: number; z: number; table: Size },
	{ id, random }: Pick<TableChance, 'id' | 'random'>
): Piece[] {
	const piles: Piece[] = [];
	for (const shape of ['card', 'token'] as const) {
		const those = held.filter((piece) => piece.shape === shape);
		const sides = those.flatMap((piece) => piece.pile);
		for (let from = 0; from < sides.length; from += MAX_PILE) {
			// As big as the first of them: a table's cards are mostly one size.
			const { width } = sizeOfPiece(those[0]);
			piles.push({
				id: id(),
				shape,
				...cutOf(those[0]),
				...onTable(x + piles.length * width * 1.1, y, table),
				z: z + piles.length,
				turn: 0,
				down: true,
				pile: shuffled(sides.slice(from, from + MAX_PILE), random)
			});
		}
	}
	return piles;
}

/** Someone at the table, by member id; their name is for the log, none for who left the room. */
export interface TablePerson {
	member: string;
	name?: string;
}

/** The hand of `from` goes to `to`, or face down on the table around this place. */
export interface HandGiven {
	by: string;
	from: TablePerson;
	to: TablePerson | { x: number; y: number };
}

/** The table once that hand has gone where the host gave it; none when it is empty. */
export function giveHand(
	table: OpenTable,
	{ by, from, to }: HandGiven,
	chance: TableChance
): TableChange | undefined {
	const all = [...table.pieces.values()];
	const held = all.filter((piece) => piece.holder === from.member).sort((a, b) => a.z - b.z);
	if (!held.length) return undefined;
	const z = Math.max(0, ...all.map((piece) => piece.z)) + 1;
	const line: TableDone = {
		id: chance.id(),
		by,
		at: chance.now,
		did: 'member' in to ? 'give-hand' : 'put-hand',
		...(from.name ? { from: from.name } : {}),
		before: held,
		added: []
	};
	if ('member' in to) {
		const set = held.map((piece, i) => ({ ...piece, holder: to.member, z: z + i }));
		return { set, gone: [], line: { ...line, ...(to.name ? { to: to.name } : {}) } };
	}
	const set = pilesOf(held, { ...to, z, table: table.size }, chance);
	return {
		set,
		gone: held.map((piece) => piece.id),
		line: { ...line, added: set.map((piece) => piece.id) }
	};
}
