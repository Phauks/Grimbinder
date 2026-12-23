import { describe, expect, it } from 'vitest';
import { TYPING_GAP_MS, TypingPace, typingReaches } from './chat-typing.ts';
import {
	DEFAULT_COMMUNICATION,
	moveTo,
	newVoiceState,
	openRoom,
	STORYTELLER,
	type VoiceMember,
	type VoiceState
} from './room-voice.ts';
import { chatRecipients, spectatorRecipients } from './room-chat.ts';
import { join, newRoom, setInbox, type RoomState } from './room.ts';
import { deskMessage } from './storyteller-chat.ts';

const roster: VoiceMember[] = [
	{ memberId: 'ann', seated: true },
	{ memberId: 'bob', seated: true },
	{ memberId: 'cat', seated: true },
	{ memberId: 'spec', seated: false }
];
const everyone = [STORYTELLER, 'ann', 'bob', 'cat', 'spec'];

/** A room with everyone in `roster`, whose Storyteller chat goes one way or both. */
function room(both: boolean): RoomState {
	let r = setInbox(newRoom('hash'), true);
	for (const { memberId } of roster) r = join(r, memberId)!;
	r = {
		...r,
		members: r.members.map((m) => (m.memberId === 'spec' ? m : { ...m, seatId: m.memberId }))
	};
	return deskMessage(r, STORYTELLER, { type: 'storyteller-two-way', on: both }, 0, '')!;
}

const reaches = (
	sender: string,
	where: Parameters<typeof typingReaches>[5],
	voice: VoiceState | undefined = newVoiceState(),
	r = room(true)
) => typingReaches(voice, r, roster, everyone, sender, where);

describe('who sees that someone types in a game', () => {
	it('is everyone their message would reach, and never themselves', () => {
		const voice = newVoiceState();
		const { chat, to } = reaches('ann', {});
		expect(chat).toBe('room');
		expect(to).toEqual(chatRecipients(voice, roster, 'ann', everyone));
		expect(to).toContain('bob');
		expect(to).not.toContain('ann');
	});

	it('stays inside a room', () => {
		let voice = openRoom(newVoiceState(), 'lib', 'Library');
		voice = moveTo(voice, roster, 'ann', 'lib');
		voice = moveTo(voice, roster, 'bob', 'lib');
		const { to } = reaches('ann', {}, voice);
		expect(to).toContain('bob');
		expect(to).not.toContain('cat');
	});

	it('keeps the spectators apart from the players', () => {
		const others = everyone.filter((who) => who !== 'spec');
		expect(reaches('spec', { channel: 'spectators' })).toEqual({
			chat: 'spectators',
			to: spectatorRecipients(newVoiceState(), roster, others)
		});
		expect(reaches('spec', { channel: 'spectators' }).to).not.toContain('ann');
		expect(reaches('ann', { channel: 'spectators' }).to).toEqual([]);
	});

	it('is only the other person in a private chat, when the game allows one', () => {
		const base = newVoiceState();
		const rules = (rule: 'anyone' | 'none') => ({
			...base,
			communication: {
				...DEFAULT_COMMUNICATION,
				day: { ...DEFAULT_COMMUNICATION.day, private: rule }
			}
		});
		expect(reaches('ann', { to: 'bob' }, rules('none')).to).toEqual([]);
		expect(reaches('ann', { to: 'bob' }, rules('anyone'))).toEqual({
			chat: 'private',
			to: ['bob']
		});
		expect(reaches('ann', { to: 'nobody' }).to).toEqual([]);
		expect(reaches('ann', { to: 'ann' }).to).toEqual([]);
	});

	it('is nobody without a call, except in the Storyteller chat', () => {
		const none = (where: Parameters<typeof typingReaches>[5]) =>
			typingReaches(undefined, room(true), roster, everyone, 'ann', where).to;
		expect(none({})).toEqual([]);
		expect(none({ to: 'bob' })).toEqual([]);
		expect(none({ to: STORYTELLER })).toEqual([STORYTELLER]);
	});

	it('shows in the Storyteller chat only while it goes both ways', () => {
		expect(reaches(STORYTELLER, { to: 'ann' }).to).toEqual(['ann']);
		const oneWay = room(false);
		expect(reaches('ann', { to: STORYTELLER }, undefined, oneWay).to).toEqual([]);
		expect(reaches(STORYTELLER, { to: 'ann' }, undefined, oneWay).to).toEqual([]);
		const muted = { ...room(true), spectatorsMuted: true as const };
		expect(reaches('spec', { to: STORYTELLER }, undefined, muted).to).toEqual([]);
		// The Storyteller may still write to them.
		expect(reaches(STORYTELLER, { to: 'spec' }, undefined, muted).to).toEqual(['spec']);
	});
});

describe('the pace', () => {
	it('lets one through per person at a time', () => {
		const pace = new TypingPace();
		expect(pace.allows('ann', 0)).toBe(true);
		expect(pace.allows('ann', TYPING_GAP_MS - 1)).toBe(false);
		expect(pace.allows('bob', 10)).toBe(true);
		expect(pace.allows('ann', TYPING_GAP_MS)).toBe(true);
	});

	it('lets one stop through after each, and none on its own', () => {
		const pace = new TypingPace();
		expect(pace.allows('ann', 0, true)).toBe(false);
		pace.allows('ann', 0);
		expect(pace.allows('ann', 10, true)).toBe(true);
		expect(pace.allows('ann', 20, true)).toBe(false);
		expect(pace.allows('ann', 30)).toBe(false);
	});
});
