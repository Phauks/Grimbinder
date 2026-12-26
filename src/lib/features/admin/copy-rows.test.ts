import { expect, it } from 'vitest';
import type { CopyContents } from '#lib/core/protocol/account/admin-copies-protocol.ts';
import { canPutBack, copyRows, restoreRequest } from './copy-rows.ts';

const contents: CopyContents = {
	copy: {
		id: '20261222T090000Z',
		at: 0,
		reason: 'nightly',
		accounts: 2,
		items: 2,
		reports: 1,
		games: 5,
		failed: 0
	},
	accounts: [
		{ id: 'here', email: 'here@example.com', username: null, docs: 1, state: 'here' },
		{ id: 'gone', email: 'gone@example.com', username: null, docs: 1, state: 'gone' }
	],
	items: [
		{ id: 'item-here', name: 'Here', author: 'a', state: 'here' },
		{ id: 'item-gone', name: 'Gone', author: 'a', state: 'gone' }
	],
	reports: [{ id: 7, title: 'Lost', state: 'gone' }],
	gamesGone: 3
};

it('lists what is missing first, with the games as one row', () => {
	const rows = copyRows(contents);
	expect(rows.map((r) => r.key)).toEqual([
		'games:',
		'account:gone',
		'item:item-gone',
		'report:7',
		'account:here',
		'item:item-here'
	]);
	expect(rows.filter((r) => !canPutBack(r)).map((r) => r.key)).toEqual(['item:item-here']);
	expect(copyRows({ ...contents, gamesGone: 0 }).some((r) => r.kind === 'games')).toBe(false);
});

it('asks for exactly the ticked rows', () => {
	const rows = copyRows(contents);
	expect(restoreRequest(rows.slice(0, 4), true)).toEqual({
		accounts: ['gone'],
		items: ['item-gone'],
		reports: [7],
		games: true,
		replace: true
	});
	expect(restoreRequest([rows[4]], false)).toEqual({
		accounts: ['here'],
		items: [],
		reports: [],
		games: false,
		replace: false
	});
});
