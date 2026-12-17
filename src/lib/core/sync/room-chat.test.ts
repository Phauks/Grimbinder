import { describe, expect, it } from 'vitest';
import {
	CALL,
	CHAT_BURST,
	CHAT_WINDOW_MS,
	MAX_CHAT_TEXT,
	canChat,
	canSpectatorChat,
	chatRate,
	chatRecipients,
	chatScope,
	cleanChatText,
	spectatorRecipients
} from './room-chat.ts';
import {
	moveTo,
	newVoiceState,
	openRoom,
	setCall,
	setPhase,
	STORYTELLER,
	TOWN,
	type VoiceMember,
	type VoiceState
} from './room-voice.ts';

const members: VoiceMember[] = [
	{ memberId: 'ann', seated: true },
	{ memberId: 'bob', seated: true },
	{ memberId: 'cat', seated: true },
	{ memberId: 'spec', seated: false }
];
const everyone = [STORYTELLER, 'ann', 'bob', 'cat', 'spec'];

function annAndBobInLibrary(): VoiceState {
	let voice = openRoom(newVoiceState(), 'lib', 'Library');
	voice = moveTo(voice, members, 'ann', 'lib');
	return moveTo(voice, members, 'bob', 'lib');
}

describe('room chat: who receives a message', () => {
	it('reaches everyone else in Town by day', () => {
		const voice = newVoiceState();
		expect(chatRecipients(voice, members, 'ann', everyone)).toEqual([
			STORYTELLER,
			'bob',
			'cat',
			'spec'
		]);
		expect(chatScope(voice, members, 'ann')).toBe(TOWN);
	});

	it("keeps a room's messages inside the room", () => {
		const voice = annAndBobInLibrary();
		expect(chatRecipients(voice, members, 'ann', everyone)).toEqual(['bob']);
		expect(chatRecipients(voice, members, 'cat', everyone)).toEqual([STORYTELLER, 'spec']);
		expect(chatScope(voice, members, 'ann')).toBe('lib');
		expect(chatScope(voice, members, 'cat')).toBe(TOWN);
	});

	it('lets the Storyteller read the rooms only when listening in', () => {
		const voice = { ...annAndBobInLibrary(), storytellerListens: true as const };
		expect(chatRecipients(voice, members, 'ann', everyone)).toEqual([STORYTELLER, 'bob']);
	});

	it("keeps the Storyteller's call to the people in it", () => {
		const voice = setCall(newVoiceState(), members, ['cat']);
		expect(chatRecipients(voice, members, STORYTELLER, everyone)).toEqual(['cat']);
		expect(chatRecipients(voice, members, 'cat', everyone)).toEqual([STORYTELLER]);
		expect(chatRecipients(voice, members, 'ann', everyone)).toEqual(['bob', 'spec']);
		expect(chatScope(voice, members, 'cat')).toBe(CALL);
		expect(chatScope(voice, members, STORYTELLER)).toBe(CALL);
	});

	it('reaches nobody at night outside the call', () => {
		const voice = setPhase(newVoiceState(), 'night');
		expect(chatRecipients(voice, members, 'ann', everyone)).toEqual([]);
		expect(chatRecipients(voice, members, STORYTELLER, everyone)).toEqual([]);
	});

	it("hides a spectator's messages unless spectators may speak", () => {
		const voice = newVoiceState();
		expect(chatRecipients(voice, members, 'spec', everyone)).toEqual([]);
		const speaking = { ...voice, spectatorsSpeak: true as const };
		expect(chatRecipients(speaking, members, 'spec', everyone)).toEqual([
			STORYTELLER,
			'ann',
			'bob',
			'cat'
		]);
	});
});

describe('room chat: who may type', () => {
	it('lets seated players and the Storyteller type by day', () => {
		const voice = newVoiceState();
		expect(canChat(voice, members, 'ann')).toBe(true);
		expect(canChat(voice, members, STORYTELLER)).toBe(true);
		expect(canChat(voice, members, 'stranger')).toBe(false);
	});

	it('lets spectators type only when they may speak', () => {
		expect(canChat(newVoiceState(), members, 'spec')).toBe(false);
		expect(canChat({ ...newVoiceState(), spectatorsSpeak: true }, members, 'spec')).toBe(true);
	});

	it("lets only the Storyteller's call type at night", () => {
		const night = setPhase(newVoiceState(), 'night');
		expect(canChat(night, members, 'ann')).toBe(false);
		expect(canChat(night, members, STORYTELLER)).toBe(false);
		const called = setCall(night, members, ['ann']);
		expect(canChat(called, members, 'ann')).toBe(true);
		expect(canChat(called, members, 'bob')).toBe(false);
		expect(canChat(called, members, STORYTELLER)).toBe(true);
	});
});

describe("spectators' chat", () => {
	const crowd: VoiceMember[] = [...members, { memberId: 'spec2', seated: false }];
	const all = [...everyone, 'spec2'];

	it('reaches the Storyteller and every spectator, never a seat', () => {
		expect(spectatorRecipients(crowd, all)).toEqual([STORYTELLER, 'spec', 'spec2']);
	});

	it('lets spectators and the Storyteller type, and no player', () => {
		expect(canSpectatorChat(crowd, 'spec')).toBe(true);
		expect(canSpectatorChat(crowd, STORYTELLER)).toBe(true);
		expect(canSpectatorChat(crowd, 'ann')).toBe(false);
		expect(canSpectatorChat(crowd, 'stranger')).toBe(false);
	});

	it("doesn't follow the voice rules: open at night and when spectators may not speak", () => {
		// It is decided by seats alone, so night and the room's switches don't change it.
		expect(canChat(setPhase(newVoiceState(), 'night'), crowd, 'spec')).toBe(false);
		expect(canSpectatorChat(crowd, 'spec')).toBe(true);
	});

	it('closes for someone who takes a seat', () => {
		const seated = crowd.map((m) => (m.memberId === 'spec' ? { ...m, seated: true } : m));
		expect(canSpectatorChat(seated, 'spec')).toBe(false);
		expect(spectatorRecipients(seated, all)).toEqual([STORYTELLER, 'spec2']);
	});
});

describe('room chat: text and pace', () => {
	it('trims, drops control characters, keeps line breaks and cuts long text', () => {
		expect(cleanChatText('  hi\u0007 there\nfriend  ')).toBe('hi there\nfriend');
		expect(cleanChatText('   ')).toBeNull();
		expect(cleanChatText(42)).toBeNull();
		expect(cleanChatText('x'.repeat(MAX_CHAT_TEXT + 50))).toHaveLength(MAX_CHAT_TEXT);
	});

	it('allows a burst of messages, then waits for the window to pass', () => {
		let times: number[] = [];
		for (let i = 0; i < CHAT_BURST; i++) {
			const next = chatRate(times, 1000 + i);
			expect(next.allowed).toBe(true);
			times = next.times;
		}
		expect(chatRate(times, 1000 + CHAT_BURST).allowed).toBe(false);
		expect(chatRate(times, 1000 + CHAT_WINDOW_MS).allowed).toBe(true);
	});
});
