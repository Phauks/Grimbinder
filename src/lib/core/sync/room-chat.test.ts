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
	canMessage,
	cleanChatText,
	cleanReaction,
	messageable,
	neighboursOf,
	spectatorRecipients
} from './room-chat.ts';
import {
	DEFAULT_COMMUNICATION,
	moveTo,
	newVoiceState,
	openRoom,
	setCall,
	setPhase,
	STORYTELLER,
	switchCall,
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

	it('takes the Storyteller’s messages where they are', () => {
		const voice = moveTo(annAndBobInLibrary(), members, STORYTELLER, 'lib', true);
		expect(chatScope(voice, members, STORYTELLER)).toBe('lib');
		expect(chatRecipients(voice, members, STORYTELLER, everyone)).toEqual(['ann', 'bob']);
		expect(chatRecipients(voice, members, 'ann', everyone)).toEqual([STORYTELLER, 'bob']);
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
		const speaking = {
			...voice,
			communication: { ...DEFAULT_COMMUNICATION, spectatorVoice: true }
		};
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
		const communication = { ...DEFAULT_COMMUNICATION, spectatorVoice: true };
		expect(canChat({ ...newVoiceState(), communication }, members, 'spec')).toBe(true);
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
	const day = newVoiceState();

	it('reaches the Storyteller and every spectator, never a seat', () => {
		expect(spectatorRecipients(day, crowd, all)).toEqual([STORYTELLER, 'spec', 'spec2']);
	});

	it('lets spectators and the Storyteller type, and no player', () => {
		expect(canSpectatorChat(day, crowd, 'spec')).toBe(true);
		expect(canSpectatorChat(day, crowd, STORYTELLER)).toBe(true);
		expect(canSpectatorChat(day, crowd, 'ann')).toBe(false);
		expect(canSpectatorChat(day, crowd, 'stranger')).toBe(false);
	});

	it("doesn't follow the voice rules: open at night and when spectators may not speak", () => {
		// It is decided by seats alone, so night and the room's switches don't change it.
		expect(canChat(setPhase(newVoiceState(), 'night'), crowd, 'spec')).toBe(false);
		expect(canSpectatorChat(day, crowd, 'spec')).toBe(true);
	});

	it('closes for someone who takes a seat', () => {
		const seated = crowd.map((m) => (m.memberId === 'spec' ? { ...m, seated: true } : m));
		expect(canSpectatorChat(day, seated, 'spec')).toBe(false);
		expect(spectatorRecipients(day, seated, all)).toEqual([STORYTELLER, 'spec2']);
	});

	it("is shut when the game has no spectators' chat", () => {
		const none = { ...day, communication: { ...DEFAULT_COMMUNICATION, spectatorChat: false } };
		expect(canSpectatorChat(none, crowd, 'spec')).toBe(false);
		expect(canSpectatorChat(none, crowd, STORYTELLER)).toBe(false);
	});
});

describe('private messages (Trevor, 2026-12-17: "in botc online, you can send messages to your neighbors")', () => {
	// Seats clockwise: ann 0, bob 1, cat 2, dee 3; dee sits beside ann round the table.
	const table: VoiceMember[] = [
		{ memberId: 'cat', seated: true, seat: 2 },
		{ memberId: 'ann', seated: true, seat: 0 },
		{ memberId: 'dee', seated: true, seat: 3 },
		{ memberId: 'bob', seated: true, seat: 1 },
		{ memberId: 'spec', seated: false }
	];
	const all = [STORYTELLER, 'ann', 'bob', 'cat', 'dee', 'spec'];
	const day = newVoiceState();
	const withRule = (rule: 'none' | 'neighbours' | 'anyone') => ({
		...day,
		communication: {
			...DEFAULT_COMMUNICATION,
			day: { ...DEFAULT_COMMUNICATION.day, private: rule }
		}
	});

	it('finds the players seated either side, round the table', () => {
		expect(neighboursOf(table, 'ann').sort()).toEqual(['bob', 'dee']);
		expect(neighboursOf(table, 'dee').sort()).toEqual(['ann', 'cat']);
		expect(neighboursOf(table, 'spec')).toEqual([]);
	});

	it('lets a player message their neighbours and the Storyteller by day, as Blood on the Clocktower does', () => {
		expect(messageable(day, table, 'ann', all)).toEqual(['bob', 'dee']);
		expect(canMessage(day, table, 'ann', 'cat')).toBe(false);
	});

	it("at night leaves nobody, as the Storyteller chat is the room's own", () => {
		const night = setPhase(day, 'night');
		expect(messageable(night, table, 'ann', all)).toEqual([]);
		expect(canMessage(night, table, STORYTELLER, 'cat')).toBe(false);
	});

	it('follows the game: anyone, or nobody but the Storyteller', () => {
		expect(messageable(withRule('anyone'), table, 'ann', all)).toEqual(['bob', 'cat', 'dee']);
		expect(messageable(withRule('none'), table, 'ann', all)).toEqual([]);
	});

	it('lets a spectator message no player', () => {
		expect(messageable(withRule('anyone'), table, 'spec', all)).toEqual([]);
		expect(messageable(day, table, STORYTELLER, all)).toEqual([]);
		expect(canMessage(day, table, 'ann', 'stranger')).toBe(false);
	});

	it('takes only the fixed reactions', () => {
		expect(cleanReaction('👍')).toBe('👍');
		expect(cleanReaction('vote ann')).toBeNull();
	});
});

describe('the game decides typed chat', () => {
	const rules = (chat: 'open' | 'call' | 'off', night: 'open' | 'call' | 'off' = 'call') => ({
		...DEFAULT_COMMUNICATION,
		day: { ...DEFAULT_COMMUNICATION.day, chat },
		night: { ...DEFAULT_COMMUNICATION.night, chat: night }
	});

	it('off: nobody types, the Storyteller included', () => {
		const voice = { ...newVoiceState(), communication: rules('off') };
		expect(canChat(voice, members, 'ann')).toBe(false);
		expect(canChat(voice, members, STORYTELLER)).toBe(false);
	});

	it('open at night: the table types to each other', () => {
		const voice = setPhase({ ...newVoiceState(), communication: rules('open', 'open') }, 'night');
		expect(canChat(voice, members, 'ann')).toBe(true);
		expect(chatRecipients(voice, members, 'ann', everyone)).toEqual([
			STORYTELLER,
			'bob',
			'cat',
			'spec'
		]);
	});

	it('follows the chat rule, not the voice rule', () => {
		const voice = {
			...newVoiceState(),
			communication: { ...rules('open'), day: { ...rules('open').day, voice: 'off' as const } }
		};
		expect(chatRecipients(voice, members, 'ann', everyone)).toEqual([
			STORYTELLER,
			'bob',
			'cat',
			'spec'
		]);
	});
});

// Trevor, 2026-12-17: "even if voice and video is on, having chat on is still a storyteller decision".
describe("the Storyteller's Chat switch", () => {
	it('chat off: nobody types, messages or uses the spectators chat, though voice is on', () => {
		const voice = switchCall(newVoiceState(), false, 'chat')!;
		expect(canChat(voice, members, 'ann')).toBe(false);
		expect(canChat(voice, members, STORYTELLER)).toBe(false);
		expect(canMessage(voice, members, 'ann', 'bob')).toBe(false);
		expect(canSpectatorChat(voice, members, 'spec')).toBe(false);
	});

	it('chat on alone works with voice and video off', () => {
		const voice = switchCall(undefined, true, 'chat')!;
		expect(canChat(voice, members, 'ann')).toBe(true);
		expect(chatRecipients(voice, members, 'ann', everyone)).toContain('bob');
		expect(canSpectatorChat(voice, members, 'spec')).toBe(true);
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

describe('room chat: a game whose dead are silent', () => {
	const withDead: VoiceMember[] = [
		...members.filter((m) => m.memberId !== 'bob'),
		{ memberId: 'bob', seated: true, dead: true }
	];
	const silent: VoiceState = { ...newVoiceState(), deadSilent: true };

	it('keeps a dead player from typing to the town, but not from the Storyteller', () => {
		expect(canChat(silent, withDead, 'bob')).toBe(false);
		expect(canChat(silent, withDead, 'ann')).toBe(true);
		expect(canChat(newVoiceState(), withDead, 'bob')).toBe(true);
		expect(chatRecipients(silent, withDead, 'bob', everyone)).toEqual([STORYTELLER]);
	});
});
