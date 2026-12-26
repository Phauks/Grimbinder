import { expect, it } from 'vitest';
import { scheduleNoticeMessage } from '#lib/core/schedule/schedule-push.ts';
import type { PushMessage } from '#lib/core/sync/room-push.ts';
import { appPush, CALL_TOWN_TAG, shownPush } from './shown.ts';

const at = () => 'Fri 19:00';

const PUSHES = {
	'call-town': { type: 'call-town', code: '123456' },
	'friend-invite': { type: 'friend-invite', from: 'Ana', title: 'Fog' },
	'group-game': { type: 'group-game', group: 'g1', from: 'Ana', title: 'Fog' },
	ruling: { type: 'ruling', from: 'Ana', title: 'Fog' },
	'scheduled-open': { type: 'scheduled-open', id: 'abcdefghij', name: 'Fog night' },
	'scheduled-notice': scheduleNoticeMessage('soon', 'abcdefghij', 'Fog night', 5000),
	'public-game': { type: 'public-game', code: 'abc', name: 'Fog night', game: 'Last Orders' },
	'account-message': { type: 'account-message', chat: 'c1', from: 'Ana', name: '' },
	'slow-game': { type: 'slow-game', news: 'wrote', by: 'Ana', code: '123456' }
} satisfies Record<PushMessage['type'], PushMessage>;

it('says something for every kind of push, and opens a page of ours', () => {
	for (const push of Object.values<PushMessage>(PUSHES)) {
		const { title, tag, open } = shownPush(push, at);
		expect(title, push.type).toBeTruthy();
		expect(title, push.type).not.toMatch(/[{}]/);
		expect(tag, push.type).toBeTruthy();
		expect(open, push.type).toMatch(/^\/[a-z]/);
		if (push.type !== 'call-town') expect(tag, push.type).not.toBe(CALL_TOWN_TAG);
	}
});

it('shows a push it can’t read as a Back to town call', () => {
	expect(shownPush(undefined, at).tag).toBe(CALL_TOWN_TAG);
	expect(shownPush({ type: 'later' } as unknown as PushMessage, at).tag).toBe(CALL_TOWN_TAG);
});

it('leaves the time for the app to write in its own time zone', () => {
	const shown = appPush(PUSHES['scheduled-notice']);
	expect(shown.at).toBe(5000);
	expect(shown.title + shown.body).toContain('{when}');
	expect(shownPush(PUSHES['scheduled-notice'], at).body).toContain('Fri 19:00');
});
