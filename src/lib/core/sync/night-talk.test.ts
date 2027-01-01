import { describe, expect, it } from 'vitest';
import {
	chosenRules,
	cleanNightChoices,
	cleanPrivateWith,
	cleanSeen,
	mayChangeNight,
	nightHas,
	withNightChoices
} from './night-talk.ts';
import { canChat, canMessage, chatRecipients } from './room-chat.ts';
import { mayTalk } from './room-voice-talks.ts';
import {
	DEFAULT_COMMUNICATION as CLOCKTOWER,
	hasCall,
	newVoiceState,
	receives,
	setPhase,
	STORYTELLER,
	type Communication,
	type VoiceMember,
	type VoiceState
} from './room-voice.ts';

const members: VoiceMember[] = ['ann', 'bob', 'cat'].map((memberId, seat) => ({
	memberId,
	seated: true,
	seat
}));
const night = (communication: Communication) =>
	setPhase({ ...newVoiceState(), communication }, 'night');
const everyone = [STORYTELLER, 'ann', 'bob', 'cat'];

describe('what people outside a place or a private talk see', () => {
	it('is the game’s own rule until the Storyteller chooses, by day only', () => {
		const rules = { ...CLOCKTOWER, talksNight: 'hidden' as const };
		expect(chosenRules(rules, {})).toBe(rules);
		const chosen = chosenRules(rules, { seen: { places: 'video', talks: 'hidden' } });
		expect(chosen).toEqual({ ...rules, placesSeen: 'video', talksDay: 'hidden' });
		// A game with no private talks still has none.
		const none = { ...rules, talksDay: 'off' as const };
		expect(chosenRules(none, { seen: { talks: 'video' } }).talksDay).toBe('off');
	});

	it('reads only its own choices from storage', () => {
		expect(cleanSeen({ places: 'video', talks: 'loud' })).toEqual({ places: 'video' });
		expect(cleanSeen({ places: 1 })).toBeUndefined();
	});
});

describe('what players may do at night', () => {
	it('is the game’s own rule until the Storyteller changes it', () => {
		expect(withNightChoices(CLOCKTOWER)).toBe(CLOCKTOWER);
		expect(withNightChoices(CLOCKTOWER, { chat: false })).toBe(CLOCKTOWER);
		expect(canChat(night(CLOCKTOWER), members, 'ann')).toBe(false);
	});

	it('changes one way of talking and leaves the others', () => {
		const chat = night(withNightChoices(CLOCKTOWER, { chat: true }));
		expect(chatRecipients(chat, members, 'ann', everyone)).toEqual([STORYTELLER, 'bob', 'cat']);
		expect(canMessage(chat, members, 'ann', 'bob')).toBe(false);
		expect(receives(chat, members, 'bob', 'ann', 'audio')).toBe(false);

		const voice = night(withNightChoices(CLOCKTOWER, { voice: true }));
		expect(receives(voice, members, 'bob', 'ann', 'audio')).toBe(true);
		expect(receives(voice, members, 'bob', 'ann', 'video')).toBe(false);
		expect(canChat(voice, members, 'ann')).toBe(false);

		const video = night(withNightChoices(CLOCKTOWER, { video: true }));
		expect(receives(video, members, 'bob', 'ann', 'video')).toBe(true);

		const notes = night(withNightChoices(CLOCKTOWER, { private: true }));
		expect(canMessage(notes, members, 'ann', 'bob')).toBe(true);
		expect(canChat(notes, members, 'ann')).toBe(false);

		expect(mayTalk(night(CLOCKTOWER), members, 'ann')).toBe(false);
		const talks = withNightChoices(CLOCKTOWER, { talks: true });
		expect(mayTalk(night(talks), members, 'ann')).toBe(true);
		// Nobody else learns who is talking while eyes are closed.
		expect(talks.talksNight).toBe('hidden');
	});

	it('keeps private messages to whom they reach by day', () => {
		const anyone = { ...CLOCKTOWER, day: { ...CLOCKTOWER.day, private: 'anyone' as const } };
		expect(withNightChoices(anyone, { private: true }).night.private).toBe('anyone');
	});

	it('never touches the day', () => {
		const all = { voice: true, video: true, chat: true, private: true, talks: true };
		const rules = withNightChoices(CLOCKTOWER, all);
		expect(rules.day).toBe(CLOCKTOWER.day);
		expect(rules.talksDay).toBe(CLOCKTOWER.talksDay);
	});

	it('turns off what a game has at night, with the Storyteller’s call still there', () => {
		const loud: Communication = { ...CLOCKTOWER, night: CLOCKTOWER.day, talksNight: 'shown' };
		const rules = withNightChoices(loud, { voice: false, private: false, talks: false });
		expect(rules.night).toEqual({ voice: 'call', video: 'open', chat: 'open', private: 'none' });
		expect(rules.talksNight).toBe('off');
		// Left on, a talk the table sees stays one.
		expect(withNightChoices(loud, { talks: true }).talksNight).toBe('shown');
	});

	it('is only what the game lets the Storyteller change', () => {
		const chatOnly: Communication = { ...CLOCKTOWER, nightChoices: ['chat'] };
		expect(mayChangeNight(chatOnly, 'chat')).toBe(true);
		expect(mayChangeNight(chatOnly, 'voice')).toBe(false);
		const rules = withNightChoices(chatOnly, { chat: true, voice: true });
		expect([nightHas(rules, 'chat'), nightHas(rules, 'voice')]).toEqual([true, false]);
		// A game with no private messages at all has none at night either.
		const silent = { ...CLOCKTOWER, day: { ...CLOCKTOWER.day, private: 'none' as const } };
		expect(mayChangeNight(silent, 'private')).toBe(false);
	});

	it('is read from storage one choice at a time', () => {
		expect(cleanNightChoices({ chat: true, voice: 'yes', else: true })).toEqual({ chat: true });
		expect(cleanNightChoices({ voice: 1 })).toBeUndefined();
		expect(cleanNightChoices(undefined)).toBeUndefined();
	});
});

describe('whom players may message privately', () => {
	const day = (communication: Communication) => ({ ...newVoiceState(), communication });
	const four = [...members, { memberId: 'dee', seated: true, seat: 3 }];
	const reaches = (rules: Communication, voice: VoiceState = day(rules)) =>
		['bob', 'cat', 'dee'].filter((to) => canMessage(voice, four, 'ann', to));

	it('is nobody, the neighbours or anyone, as the Storyteller chooses', () => {
		expect(chosenRules(CLOCKTOWER, {})).toBe(CLOCKTOWER);
		expect(reaches(chosenRules(CLOCKTOWER, { privateWith: 'none' }))).toEqual([]);
		expect(reaches(chosenRules(CLOCKTOWER, { privateWith: 'neighbours' }))).toEqual(['bob', 'dee']);
		expect(reaches(chosenRules(CLOCKTOWER, { privateWith: 'anyone' }))).toEqual([
			'bob',
			'cat',
			'dee'
		]);
	});

	it('is what a game mode or special rule says until the Storyteller chooses', () => {
		expect(chosenRules(CLOCKTOWER, {}, 'anyone').day.private).toBe('anyone');
		expect(chosenRules(CLOCKTOWER, { privateWith: 'none' }, 'anyone').day.private).toBe('none');
	});

	it('holds at night only once the night has private messages', () => {
		const anyone = chosenRules(CLOCKTOWER, { privateWith: 'anyone' });
		expect(reaches(anyone, night(anyone))).toEqual([]);
		const on = chosenRules(CLOCKTOWER, { privateWith: 'anyone', atNight: { private: true } });
		expect(reaches(on, night(on))).toEqual(['bob', 'cat', 'dee']);
		const nobody = chosenRules(CLOCKTOWER, { privateWith: 'none', atNight: { private: true } });
		expect(reaches(nobody, night(nobody))).toEqual([]);
	});

	it('is all a slow game has beside the town’s chat: no call and no private talks', () => {
		const slow = chosenRules(CLOCKTOWER, {
			slow: { days: 2, nights: 1 },
			privateWith: 'anyone',
			atNight: { voice: true, talks: true }
		});
		expect(hasCall(slow)).toBe(false);
		expect([slow.talksDay, slow.talksNight]).toEqual(['off', 'off']);
		expect(slow.day.chat).toBe('open');
		expect(reaches(slow)).toEqual(['bob', 'cat', 'dee']);
	});

	it('is read from storage only as one of the three', () => {
		expect(cleanPrivateWith('anyone')).toBe('anyone');
		expect(cleanPrivateWith('everyone')).toBeUndefined();
	});
});
