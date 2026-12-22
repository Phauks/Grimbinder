import { describe, expect, it } from 'vitest';
import { managesItem, readAnswer, readPeopleChange } from './workshop-people.ts';

describe('changing who works on an item', () => {
	it('reads an action and a username', () => {
		expect(readPeopleChange({ action: 'invite', name: ' ana ' })).toEqual({
			action: 'invite',
			name: 'ana'
		});
		expect(readPeopleChange({ action: 'hand-over', name: 'ana', more: 1 })).toEqual({
			action: 'hand-over',
			name: 'ana'
		});
	});

	it.each([
		undefined,
		[],
		{ action: 'invite' },
		{ action: 'invite', name: '  ' },
		{ action: 'invite', name: 'a'.repeat(41) },
		{ action: 'own', name: 'ana' }
	])('refuses %j', (body) => {
		expect(readPeopleChange(body)).toBeUndefined();
	});
});

describe('answering an invitation', () => {
	it('reads yes or no to one item or one team', () => {
		expect(readAnswer({ accept: true, item: 'abcdefghij' })).toEqual({
			accept: true,
			item: 'abcdefghij'
		});
		expect(readAnswer({ accept: false, team: 'Wildheart' })).toEqual({
			accept: false,
			team: 'Wildheart'
		});
	});

	it.each([
		{ accept: true },
		{ accept: 'yes', team: 'Wildheart' },
		{ accept: true, item: 'no' },
		{ accept: true, item: 'abcdefghij', team: 'Wildheart' }
	])('refuses %j', (body) => {
		expect(readAnswer(body)).toBeUndefined();
	});
});

it('the owner and their team manage an item, a collaborator does not', () => {
	expect(
		['owner', 'member', 'collaborator', undefined].map((r) => managesItem(r as never))
	).toEqual([true, true, false, false]);
});
