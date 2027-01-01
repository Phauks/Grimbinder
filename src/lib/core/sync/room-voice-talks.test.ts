import { describe, expect, it } from 'vitest';
import { canChat, chatRecipients, chatScope } from './room-chat.ts';
import {
	allToTown,
	DEFAULT_COMMUNICATION,
	moveTo,
	newVoiceState,
	openRoom,
	roomOf,
	receives,
	setCall,
	setPhase,
	STORYTELLER,
	switchCall,
	TOWN,
	voiceView,
	type VoiceMember,
	type VoiceState
} from './room-voice.ts';
import {
	applyTalk,
	mayTalk,
	parseTalkMessage,
	settleTalks,
	talksView,
	type TalkAction,
	type TalkRule
} from './room-voice-talks.ts';

const members: VoiceMember[] = [
	...['ana', 'ben', 'cat', 'dev'].map((memberId, seat) => ({ memberId, seated: true, seat })),
	{ memberId: 'sam', seated: false }
];
const everyone = ['ana', 'ben', 'cat', 'dev', 'sam', STORYTELLER];

function game(talksDay: TalkRule = 'shown', talksNight: TalkRule = 'off'): VoiceState {
	return {
		...newVoiceState(),
		communication: { ...DEFAULT_COMMUNICATION, talksDay, talksNight }
	};
}

let made = 0;
function act(voice: VoiceState, who: string, action: TalkAction, now = 1000): VoiceState {
	return applyTalk(voice, members, who, action, { id: `talk-${++made}`, now });
}
const idOf = (voice: VoiceState, at = 0) => voice.talks![at].id;

/** Ana and Ben talking apart. */
function anaAndBen(voice = game()): VoiceState {
	const asked = act(voice, 'ana', { do: 'invite', members: ['ben'] });
	return act(asked, 'ben', { do: 'join', talk: idOf(asked) });
}
const hears = (voice: VoiceState, listener: string) =>
	everyone.filter((speaker) => receives(voice, members, listener, speaker, 'audio'));

describe('private talks', () => {
	it('starts once the other joins; until then nobody leaves the rest', () => {
		const asked = act(game(), 'ana', { do: 'invite', members: ['ben'] });
		expect(hears(asked, 'ana')).toEqual(['ben', 'cat', 'dev', STORYTELLER]);
		expect(talksView(asked, members, 'ben')).toEqual({
			may: true,
			invites: [{ id: idOf(asked), by: 'ana', people: ['ana'] }]
		});
		expect(talksView(asked, members, 'cat')).toEqual({ may: true });
		const on = act(asked, 'ben', { do: 'join', talk: idOf(asked) }, 5000);
		expect(on.talks![0]).toMatchObject({ people: ['ana', 'ben'], since: 5000 });
	});

	it('lets its people hear, see and type to only each other, and nobody listen in', () => {
		const on = { ...anaAndBen(), storytellerListens: true as const };
		expect(hears(on, 'ana')).toEqual(['ben']);
		expect(hears(on, 'cat')).toEqual(['dev', STORYTELLER]);
		expect(hears(on, STORYTELLER)).toEqual(['cat', 'dev']);
		expect(hears(on, 'sam')).toEqual(['cat', 'dev', STORYTELLER]);
		expect(receives(on, members, 'cat', 'ana', 'video')).toBe(false);
		expect(chatRecipients(on, members, 'ana', everyone)).toEqual(['ben']);
		expect(chatScope(on, members, 'ana')).toBe(idOf(on));
		expect(voiceView(on, members, 'ana').here).toBe(idOf(on));
	});

	it('is declined, taken back, and ended when one person is left', () => {
		const asked = act(game(), 'ana', { do: 'invite', members: ['ben'] });
		expect(act(asked, 'ben', { do: 'decline', talk: idOf(asked) }).talks).toBeUndefined();
		expect(act(asked, 'ana', { do: 'cancel' }).talks).toBeUndefined();
		expect(act(anaAndBen(), 'ben', { do: 'leave' }).talks).toBeUndefined();
	});

	it('takes more people, who leave any other talk', () => {
		let voice = anaAndBen();
		voice = act(voice, 'cat', { do: 'invite', members: ['dev'] });
		voice = act(voice, 'dev', { do: 'join', talk: idOf(voice, 1) });
		voice = act(voice, 'ben', { do: 'invite', members: ['dev', 'ana'] });
		expect(voice.talks![0].invited).toEqual([{ who: 'dev', by: 'ben' }]);
		voice = act(voice, 'dev', { do: 'join', talk: idOf(voice) });
		expect(voice.talks).toHaveLength(1);
		expect(voice.talks![0].people).toEqual(['ana', 'ben', 'dev']);
	});

	it('shows who is talking to everyone, or to the Storyteller only, as the game says', () => {
		// Trevor, 2026-12-22: "by game it can show it player chats are hidden or public knowledge".
		const others = (voice: VoiceState) => [
			{ id: idOf(voice), people: ['ana', 'ben'], since: 1000 }
		];
		const shown = anaAndBen();
		for (const who of ['cat', 'sam', STORYTELLER])
			expect(talksView(shown, members, who)?.others).toEqual(others(shown));
		const hidden = anaAndBen(game('hidden'));
		expect(talksView(hidden, members, STORYTELLER)?.others).toEqual(others(hidden));
		// Nothing a hidden game tells another player may name the talk or its people as talking.
		expect(talksView(hidden, members, 'cat')).toEqual({ may: true });
		expect(voiceView(hidden, members, 'cat')).toEqual(voiceView(game('hidden'), members, 'cat'));
	});

	it('shows its people on camera, without sound, where the game says so', () => {
		const voice = anaAndBen(game('video'));
		expect(talksView(voice, members, 'cat')?.others?.[0].people).toEqual(['ana', 'ben']);
		for (const who of ['cat', 'sam', STORYTELLER]) {
			expect(receives(voice, members, who, 'ana', 'video')).toBe(true);
			expect(receives(voice, members, who, 'ana', 'audio')).toBe(false);
		}
		expect(receives(voice, members, 'ana', 'cat', 'video')).toBe(false);
	});

	it('lets someone ask to join a talk the table sees, and no hidden one', () => {
		const shown = anaAndBen();
		const asking = act(shown, 'cat', { do: 'ask', talk: idOf(shown) });
		expect(talksView(asking, members, 'ana')?.mine?.asking).toEqual(['cat']);
		expect(talksView(asking, members, 'cat')?.asked).toEqual([idOf(shown)]);
		expect(hears(asking, 'cat')).not.toContain('ana');
		expect(act(asking, 'dev', { do: 'let-in', member: 'cat' })).toBe(asking);
		expect(act(asking, 'ben', { do: 'turn-away', member: 'cat' }).talks![0].asking).toEqual([]);
		const inside = act(asking, 'ben', { do: 'let-in', member: 'cat' });
		expect(inside.talks![0].people).toEqual(['ana', 'ben', 'cat']);
		const hidden = anaAndBen(game('hidden'));
		expect(act(hidden, 'cat', { do: 'ask', talk: idOf(hidden) })).toBe(hidden);
	});

	it('has none where the game has none, between spectators, or with the call off', () => {
		const invite: TalkAction = { do: 'invite', members: ['ben'] };
		for (const voice of [
			game('off'),
			setPhase(game(), 'night'),
			{ ...newVoiceState(), noVoice: true as const, noVideo: true as const }
		])
			expect(act(voice, 'ana', invite)).toBe(voice);
		// A game file written before private talks says nothing of them.
		const before = { ...DEFAULT_COMMUNICATION };
		delete before.talksDay;
		delete before.talksNight;
		expect(mayTalk({ ...newVoiceState(), communication: before }, members, 'ana')).toBe(false);
		const day = game();
		expect(act(day, 'sam', invite)).toBe(day);
		expect(act(day, 'ana', { do: 'invite', members: ['sam', 'ana', 'nobody'] })).toBe(day);
		expect(act(day, STORYTELLER, invite)).toBe(day);
	});

	it('works at night where the game allows it, for typing too', () => {
		const night = anaAndBen(setPhase(game('off', 'hidden'), 'night'));
		expect(hears(night, 'ana')).toEqual(['ben']);
		expect(canChat(night, members, 'ana')).toBe(true);
		expect(canChat(night, members, 'cat')).toBe(false);
	});

	it('is joined openly by the Storyteller, who may end it', () => {
		const on = anaAndBen();
		expect(act(on, 'cat', { do: 'enter', talk: idOf(on) })).toBe(on);
		expect(act(on, 'cat', { do: 'end', talk: idOf(on) })).toBe(on);
		const with3 = act(on, STORYTELLER, { do: 'enter', talk: idOf(on) });
		expect(hears(with3, 'ana')).toEqual(['ben', STORYTELLER]);
		expect(hears(with3, STORYTELLER)).toEqual(['ana', 'ben']);
		expect(talksView(with3, members, 'ana')?.mine?.people).toContain(STORYTELLER);
		expect(act(with3, STORYTELLER, { do: 'leave' }).talks![0].people).toEqual(['ana', 'ben']);
		expect(act(on, STORYTELLER, { do: 'end', talk: idOf(on) }).talks).toBeUndefined();
	});

	it('can be asked of the Storyteller, who joins or declines like anyone', () => {
		const asked = act(game(), 'ana', { do: 'invite', members: [STORYTELLER] });
		expect(talksView(asked, members, STORYTELLER)?.invites).toEqual([
			{ id: idOf(asked), by: 'ana', people: ['ana'] }
		]);
		// Until they answer, everyone still hears both.
		expect(hears(asked, 'cat')).toEqual(['ana', 'ben', 'dev', STORYTELLER]);
		const no = act(asked, STORYTELLER, { do: 'decline', talk: idOf(asked) });
		expect(no.talks).toBeUndefined();
		const on = act(asked, STORYTELLER, { do: 'join', talk: idOf(asked) });
		expect(hears(on, 'ana')).toEqual([STORYTELLER]);
		expect(hears(on, STORYTELLER)).toEqual(['ana']);
		expect(hears(on, 'cat')).toEqual(['ben', 'dev']);
		expect(act(on, 'ana', { do: 'leave' }).talks).toBeUndefined();
	});

	it('takes the Storyteller out of a word they were having with someone', () => {
		const calling = setCall(game(), members, ['cat']);
		expect(calling.call).toBeDefined();
		const asked = act(calling, 'ana', { do: 'invite', members: [STORYTELLER] });
		const on = act(asked, STORYTELLER, { do: 'join', talk: idOf(asked) });
		expect(on.call).toBeUndefined();
		expect(asked.call).toBeDefined();
		expect(hears(on, STORYTELLER)).toEqual(['ana']);
	});

	it('is watched by spectators, a hidden one too, and its people are told by whom', () => {
		// Trevor, 2026-12-22: "Hidden talks not hidden from viewers, but show that number of viewers
		// or names are watching".
		const hidden = anaAndBen(game('hidden'));
		expect(talksView(hidden, members, 'sam')).toEqual({
			mayWatch: true,
			others: [{ id: idOf(hidden), people: ['ana', 'ben'], since: 1000 }]
		});
		const watch: TalkAction = { do: 'watch', talk: idOf(hidden) };
		// No player watches, nor does the Storyteller: they would listen in unseen, or ask.
		for (const who of ['cat', 'ana', STORYTELLER]) expect(act(hidden, who, watch)).toBe(hidden);
		// Only listening, even in a game whose spectators may talk in Town.
		const communication = { ...hidden.communication!, spectatorVoice: true, spectatorVideo: true };
		const on = { ...act(hidden, 'sam', watch), communication };
		expect(act(on, 'sam', watch)).toBe(on);
		expect(hears(on, 'sam')).toEqual(['ana', 'ben']);
		for (const who of everyone) expect(hears(on, who)).not.toContain('sam');
		expect(canChat(on, members, 'sam')).toBe(false);
		expect(chatRecipients(on, members, 'ana', everyone)).toEqual(['ben', 'sam']);
		expect(voiceView(on, members, 'sam').here).toBe(idOf(on));
		expect(talksView(on, members, 'ana')?.mine?.watching).toEqual(['sam']);
		expect(talksView(on, members, STORYTELLER)?.others?.[0].watching).toEqual(['sam']);
		expect(talksView(on, members, 'sam')?.watching).toBe(idOf(on));
		expect(talksView(on, members, 'cat')).toEqual({ may: true });
		// The table that sees who talks isn't told who watches.
		const shown = anaAndBen();
		const seen = act(shown, 'sam', { do: 'watch', talk: idOf(shown) });
		expect(talksView(seen, members, 'cat')?.others?.[0]).not.toHaveProperty('watching');
		const stopped = act(on, 'sam', { do: 'leave' });
		expect(stopped.talks).toEqual(hidden.talks);
		expect(hears(stopped, 'sam')).toEqual(['cat', 'dev', STORYTELLER]);
	});

	it('is watched one at a time, and not by someone who sits down or leaves', () => {
		let voice = act(anaAndBen(), 'cat', { do: 'invite', members: ['dev'] });
		voice = act(voice, 'dev', { do: 'join', talk: idOf(voice, 1) });
		voice = act(voice, 'sam', { do: 'watch', talk: idOf(voice) });
		voice = act(voice, 'sam', { do: 'watch', talk: idOf(voice, 1) });
		expect(voice.talks!.map((talk) => talk.watching)).toEqual([undefined, ['sam']]);
		expect(settleTalks(voice, members)).toBe(voice);
		const sat = members.map((m) => ({ ...m, seated: true }));
		for (const roster of [sat, members.filter((m) => m.memberId !== 'sam')])
			expect(settleTalks(voice, roster).talks![1].watching).toBeUndefined();
	});

	it('takes a player’s follower along, whom everyone is told of before they join', () => {
		const people = members.map((m) => (m.memberId === 'sam' ? { ...m, along: 'ben' } : m));
		const asked = act(game(), 'ana', { do: 'invite', members: ['ben'] });
		expect(talksView(asked, people, 'ana')?.mine?.coming).toEqual(['sam']);
		expect(talksView(asked, people, 'ben')?.invites?.[0].watching).toEqual(['sam']);
		const joined = act(asked, 'ben', { do: 'join', talk: idOf(asked) });
		const on = settleTalks(joined, people);
		expect(hears(on, 'sam')).toEqual(['ana', 'ben']);
		expect(talksView(on, people, 'ana')?.mine?.watching).toEqual(['sam']);
		expect(talksView(on, people, 'ana')?.mine).not.toHaveProperty('coming');
		expect(talksView(on, people, 'sam')).toMatchObject({ along: true, watching: idOf(on) });
		// Where they go is the player's choice, not theirs.
		const at = { id: 'talk-x', now: 1 };
		expect(applyTalk(on, people, 'sam', { do: 'leave' }, at)).toBe(on);
		expect(talksView(on, people, 'sam')).not.toHaveProperty('mayWatch');

		// Ben goes back to Town, or no longer takes anyone along.
		const gone = settleTalks(act(on, 'ben', { do: 'leave' }), people);
		expect(hears(gone, 'sam')).toEqual(['ana', 'ben', 'cat', 'dev', STORYTELLER]);
		expect(settleTalks(on, members).talks![0].watching).toBeUndefined();

		// Nor with someone who blocked them.
		const apart = { ...asked, apart: { sam: ['ana'] } };
		expect(talksView(apart, people, 'ben')?.invites?.[0]).not.toHaveProperty('watching');
		const without = act(apart, 'ben', { do: 'join', talk: idOf(apart) });
		const talking = settleTalks(without, people);
		expect(talking.talks![0].watching).toBeUndefined();
		// Who blocked whom is kept only while there is a talk.
		expect(talking.apart).toEqual({ sam: ['ana'] });
		expect(act(talking, 'ben', { do: 'leave' })).not.toHaveProperty('apart');
		expect(allToTown(talking)).not.toHaveProperty('apart');
	});

	it('tells someone who asks to join who watches, and who would come along with them', () => {
		const quiet = anaAndBen();
		const on = act(quiet, 'sam', { do: 'watch', talk: idOf(quiet) });
		const seen = (voice: VoiceState, who: string, people = members) =>
			talksView(voice, people, who)?.others?.[0].watching;
		const asking = act(on, 'cat', { do: 'ask', talk: idOf(on) });
		expect(seen(asking, 'cat')).toEqual(['sam']);
		// Someone who didn't ask isn't told.
		expect(seen(asking, 'dev')).toBeUndefined();

		const people = [...members, { memberId: 'tia', seated: false, along: 'cat' }];
		expect(seen(asking, 'cat', people)).toEqual(['sam', 'tia']);
		expect(seen({ ...asking, apart: { tia: ['ben'] } }, 'cat', people)).toEqual(['sam']);
	});

	it('is left by going to a place, or back to Town from one', () => {
		const talk = openRoom(anaAndBen(), 'porch', 'Porch');
		const gone = moveTo(talk, members, 'ana', 'porch');
		expect(gone.talks).toBeUndefined();
		expect(roomOf(gone, 'ana')).toBe('porch');
		expect(hears(gone, 'ben')).toEqual(['cat', 'dev', STORYTELLER]);
		// Already in Town, so only the talk is left.
		expect(moveTo(talk, members, 'ben', TOWN).talks).toBeUndefined();
	});

	it('ends at dusk, at dawn and when everyone is called back to Town', () => {
		const on = anaAndBen(game('shown', 'shown'));
		expect(setPhase(on, 'night').talks).toBeUndefined();
		expect(setPhase(anaAndBen(setPhase(on, 'night')), 'day').talks).toBeUndefined();
		expect(allToTown(on).talks).toBeUndefined();
	});

	it('lets go of whoever may no longer be in it', () => {
		const on = act(anaAndBen(), 'ana', { do: 'invite', members: ['cat'] });
		expect(settleTalks(on, members)).toBe(on);
		// The Storyteller calls Ben for a word: the talk is over, and only the two hear each other.
		const called = setCall(on, members, ['ben']);
		expect(hears(called, 'ben')).toEqual([STORYTELLER]);
		expect(settleTalks(called, members).talks).toBeUndefined();
		const left = members.filter((m) => m.memberId !== 'cat');
		expect(settleTalks(on, left).talks![0]).toMatchObject({ people: ['ana', 'ben'], invited: [] });
		expect(settleTalks({ ...on, communication: game('off').communication }, members).talks).toBe(
			undefined
		);
		expect(
			settleTalks(switchCall(switchCall(on, false, 'audio'), false, 'video')!, members).talks
		).toBe(undefined);
	});

	it('takes no dead player where the dead may not speak', () => {
		const silent = { ...game(), deadSilent: true as const };
		const dead = members.map((m) => (m.memberId === 'ben' ? { ...m, dead: true as const } : m));
		expect(mayTalk(silent, dead, 'ben')).toBe(false);
		expect(mayTalk(silent, dead, 'ana')).toBe(true);
		expect(mayTalk(game(), dead, 'ben')).toBe(true);
	});

	it('reads only well-formed messages', () => {
		const type = 'voice-talk';
		expect(parseTalkMessage({ type, do: 'invite', members: ['ben'], more: 1 })).toEqual({
			type,
			do: 'invite',
			members: ['ben']
		});
		expect(parseTalkMessage({ type, do: 'leave' })).toEqual({ type, do: 'leave' });
		for (const bad of [
			null,
			{ type: 'voice-move', do: 'leave' },
			{ type },
			{ type, do: 'listen', talk: 'talk-1' },
			{ type, do: 'invite', members: [] },
			{ type, do: 'invite', members: [3] },
			{ type, do: 'join' },
			{ type, do: 'let-in', member: '' }
		])
			expect(parseTalkMessage(bad)).toBeNull();
	});
});
