import { expect, it } from 'vitest';
import { changedTable, shownLine, type OpenTable, type TableChange } from './acts.ts';
import { giveHand, type HandGiven } from './hands.ts';
import { handOf, shownPiece, TABLE_SIZE, type Piece } from './pieces.ts';
import { actAtTable } from './play.ts';

const held = (id: string, holder: string, z: number, shape: Piece['shape'] = 'card'): Piece => ({
	id,
	shape,
	x: 0,
	y: 0,
	z,
	turn: 0,
	holder,
	pile: [{ front: { words: id }, back: {} }]
});

/** Bo isn't here and holds two cards and a coin; Cleo holds one card. */
const pieces = [
	held('Ace', 'bo', 1),
	held('King', 'bo', 2),
	held('Coin', 'bo', 3, 'token'),
	held('Queen', 'cleo', 4)
];
const table: OpenTable = {
	seq: 0,
	size: TABLE_SIZE,
	pieces: new Map(pieces.map((piece) => [piece.id, piece])),
	log: []
};
let ids = 0;
const chance = { id: () => `id-${++ids}`, now: 1000, random: () => 0 };
const give = (to: HandGiven['to'], from = { member: 'bo', name: 'Bo' }) =>
	giveHand(table, { by: 'Ana', from, to }, chance);
function undone(after: OpenTable): OpenTable {
	const ana = { member: 'ana', name: 'Ana', people: [], ...chance };
	return changedTable(after, actAtTable(after, { do: 'undo' }, ana) as TableChange);
}
const hand = ({ pieces }: OpenTable, who: string) =>
	handOf(pieces.values(), who).map(({ face }) => face.words);

it('gives a hand to someone else, beside their own, and undoes it', () => {
	const change = give({ member: 'cleo', name: 'Cleo' })!;
	const after = changedTable(table, change);
	expect(hand(after, 'bo')).toEqual([]);
	expect(hand(after, 'cleo').toSorted()).toEqual(['Ace', 'Coin', 'King', 'Queen']);
	const line = shownLine(change.line!);
	expect(line).toMatchObject({ by: 'Ana', did: 'give-hand', from: 'Bo', to: 'Cleo' });
	expect(JSON.stringify(line)).not.toMatch(/Ace|King|Coin/);
	expect(hand(undone(after), 'bo').toSorted()).toEqual(['Ace', 'Coin', 'King']);
	expect(hand(undone(after), 'cleo')).toEqual(['Queen']);
});

it('puts a hand face down on the table, and undoes it', () => {
	const change = give({ x: 50, y: 50 })!;
	const after = changedTable(table, change);
	expect(change.set.map(({ shape, down, pile }) => [shape, down, pile.length])).toEqual([
		['card', true, 2],
		['token', true, 1]
	]);
	expect(JSON.stringify(change.set.map(shownPiece))).not.toMatch(/Ace|King|Coin/);
	expect(change.line).toMatchObject({ did: 'put-hand', from: 'Bo' });
	expect(hand(after, 'cleo')).toEqual(['Queen']);
	const back = undone(after);
	expect(hand(back, 'bo').toSorted()).toEqual(['Ace', 'Coin', 'King']);
	expect(back.pieces.size).toBe(4);
});

it('does nothing with an empty hand', () => {
	expect(give({ member: 'cleo' }, { member: 'dev', name: 'Dev' })).toBeUndefined();
});
