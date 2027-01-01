import { describe, expect, it } from 'vitest';
import {
	DEFAULT_COMMUNICATION,
	STORYTELLER,
	TOWN,
	type VoiceView
} from '#lib/core/sync/room-voice.ts';
import type { TalksView } from '#lib/core/sync/room-voice-talks.ts';
import { talkAsk, talkNow, talkOfOther } from './talk-now.ts';

const view = (talks?: TalksView, more: Partial<VoiceView> = {}): VoiceView => ({
	phase: 'day',
	rooms: [],
	people: {},
	here: TOWN,
	communication: DEFAULT_COMMUNICATION,
	...(talks && { talks }),
	...more
});
const mine = { id: 'talk-1', people: ['ana', 'ben'], invited: [], asking: [] };

describe('the private talk a device is in', () => {
	it('is its own once begun, or the Storyteller’s word with it, which it can’t leave', () => {
		expect(talkNow(view(), 'ana')).toBeUndefined();
		expect(talkNow(view({ mine }), 'ana')).toBeUndefined();
		expect(talkNow(view({ mine: { ...mine, since: 1 } }), 'ana')).toEqual({
			others: ['ben'],
			own: true,
			watchers: []
		});
		expect(talkNow(view(undefined, { called: true, call: ['ana', 'cat'] }), 'ana')).toEqual({
			others: [STORYTELLER, 'cat'],
			own: false,
			watchers: []
		});
	});

	it('is one a spectator watches, who sees who else does, as its people do', () => {
		const other = { id: 'talk-2', people: ['cat', 'dev'], since: 1, watching: ['sam', 'tia'] };
		const watching = view({ mayWatch: true, watching: 'talk-2', others: [other] });
		expect(talkNow(watching, 'sam')).toEqual({
			others: ['cat', 'dev'],
			own: false,
			watches: true,
			watchers: ['sam', 'tia']
		});
		const watched = view({ mine: { ...mine, since: 1, watching: ['sam'] } });
		expect(talkNow(watched, 'ana')?.watchers).toEqual(['sam']);
	});

	it('finds the talk another player is in, where the room says', () => {
		const other = { id: 'talk-2', people: ['cat', 'dev'], since: 1 };
		expect(talkOfOther(view({ others: [other] }), 'dev')).toEqual(other);
		expect(talkOfOther(view({ others: [other] }), 'ana')).toBeUndefined();
		expect(talkOfOther(view(), undefined)).toBeUndefined();
	});

	it('shows an invitation first, then who asks in, then who it waits for', () => {
		const busy = { ...mine, since: 1, invited: ['dev'], asking: ['cat'], coming: ['tia'] };
		const invites = [{ id: 'talk-3', by: 'eve', people: ['eve'] }];
		expect(talkAsk(view({ mine: busy, invites }))).toMatchObject({ kind: 'invited', by: 'eve' });
		expect(talkAsk(view({ mine: busy }))).toEqual({
			kind: 'asking',
			who: 'cat',
			watching: ['tia']
		});
		expect(talkAsk(view({ mine: { ...busy, asking: [] } }))).toEqual({
			kind: 'waiting',
			who: ['dev'],
			watching: ['tia']
		});
		const others = [{ id: 'talk-2', people: ['cat', 'dev'], since: 1, watching: ['sam'] }];
		expect(talkAsk(view({ others, asked: ['talk-2'] }))).toEqual({
			kind: 'waiting',
			who: ['cat', 'dev'],
			watching: ['sam']
		});
		expect(talkAsk(view({ others }))).toBeUndefined();
	});
});
