import { beforeEach, describe, expect, it } from 'vitest';
import type { AccountUser } from '#lib/core/protocol/account/account-protocol.ts';
import { account } from '#lib/features/account/account.svelte.ts';
import { keepPost, keepReply, keptPost, keptReply, replyPlace } from './forum-words.ts';

const post = { board: 'rulings', game: 'mafia', ask: 'fix', title: 'A tie', text: '' } as const;
const use = (id?: string) =>
	account.changed({
		user: id ? ({ id, email: `${id}@example.com` } as AccountUser) : null,
		delivery: 'preview'
	});

beforeEach(() => {
	localStorage.clear();
	use('ann');
});

describe('a post or reply not sent yet', () => {
	it('is there until it is sent, each in its own place', () => {
		const [here, under] = [replyPlace(5, false), replyPlace(5, false, 'r1')];
		keepPost(post);
		keepReply(here, 'Nobody.');
		keepReply(under, 'Why?');
		expect(keptPost()).toEqual(post);
		expect([keptReply(here), keptReply(under)]).toEqual(['Nobody.', 'Why?']);
		// A private request can have a post's number.
		expect(keptReply(replyPlace(5, true))).toBe('');
		keepReply(here, '');
		keepPost(undefined);
		expect(keptPost()).toBeUndefined();
		expect([keptReply(here), keptReply(under)]).toEqual(['', 'Why?']);
		keepReply(under, ' ');
		expect(Object.keys(localStorage)).not.toContain('grim-games:forum-words');
	});

	it('goes as its writer signs out or another account takes over', () => {
		for (const next of [undefined, 'ben']) {
			use('ann');
			keepPost(post);
			keepReply('5', 'Nobody.');
			use(next);
			expect(Object.values(localStorage).join()).not.toMatch(/A tie|Nobody/);
		}
	});

	it('is one of the last 20 replies', () => {
		for (let n = 1; n <= 21; n++) keepReply(replyPlace(n, false), 'Hm.');
		expect(keptReply('1')).toBe('');
		expect(keptReply('2')).toBe('Hm.');
	});
});
