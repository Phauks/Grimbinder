import { expect, it } from 'vitest';
import { missingHolders } from './missing-hands.ts';

const members = [
	{ memberId: 'ana', name: 'Ana' },
	{ memberId: 'bo', name: 'Bo' },
	{ memberId: 'cleo', name: 'Cleo' }
];

it('names who holds cards and isn’t here', () => {
	expect(missingHolders({ ana: 2, bo: 5 }, members, ['ana'], 'Left')).toEqual([
		{ id: 'bo', name: 'Bo', count: 5 }
	]);
});

it('keeps the hand of someone who left the room', () => {
	expect(missingHolders({ dev: 1 }, members, ['ana'], 'Left')).toEqual([
		{ id: 'dev', name: 'Left', count: 1, left: true }
	]);
});

it('misses nobody until the room has said who is here', () => {
	expect(missingHolders({ bo: 5 }, members, undefined, 'Left')).toEqual([]);
});
