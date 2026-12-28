import { describe, expect, it } from 'vitest';
import {
	MAX_CAMERA_REPORTS,
	afterCall,
	allowCamera,
	allowedTracks,
	applyModeration,
	heldOf,
	isRemoved,
	marksOf,
	moderate,
	moderationAllows,
	moderationNow,
	moderationView,
	newModeration,
	newScreenOf,
	parseModerationMessage,
	reportCamera,
	type VoiceModeration
} from './room-voice-moderation.ts';
import type { SeatId } from '#lib/core/model/index.ts';
import type { TalkChoice, TalkPart } from './nomination-talk.ts';
import { STORYTELLER, type VoiceMember } from './room-voice.ts';
import type { Publication, WantedTrack } from './room-voice-pulls.ts';

const members: VoiceMember[] = [
	{ memberId: 'ann', seated: true },
	{ memberId: 'bob', seated: true },
	{ memberId: 'cat', seated: true },
	{ memberId: 'spec', seated: false }
];

const pub = (sessionId: string): Publication => ({
	sessionId,
	tracks: [
		{ name: 'mic', kind: 'audio' },
		{ name: 'cam', kind: 'video' }
	],
	connected: true
});
const pubs: Record<string, Publication> = {
	[STORYTELLER]: pub('s0'),
	ann: pub('s1'),
	bob: pub('s2')
};
const everything = (listener: string): WantedTrack[] =>
	Object.entries(pubs)
		.filter(([speaker]) => speaker !== listener)
		.flatMap(([speaker, p]) =>
			p.tracks.map((t) => ({ speaker, track: t.name, sessionId: p.sessionId }))
		);
const names = (tracks: WantedTrack[]) => tracks.map((t) => `${t.speaker}:${t.track}`);

describe('call moderation: the Storyteller mutes, turns cameras off and takes people out', () => {
	it('lets everything through before the Storyteller does anything', () => {
		expect(names(allowedTracks(newModeration(), pubs, 'cat', everything('cat')))).toEqual([
			'storyteller:mic',
			'storyteller:cam',
			'ann:mic',
			'ann:cam',
			'bob:mic',
			'bob:cam'
		]);
		expect(names(allowedTracks(undefined, pubs, 'cat', everything('cat')))).toHaveLength(6);
	});

	it('stops everyone receiving a muted player, the Storyteller included, but keeps their camera', () => {
		const mod = moderate(newModeration(), members, 'ann', 'mute', true);
		expect(names(allowedTracks(mod, pubs, 'bob', everything('bob')))).not.toContain('ann:mic');
		expect(names(allowedTracks(mod, pubs, 'bob', everything('bob')))).toContain('ann:cam');
		expect(moderationAllows(mod, STORYTELLER, 'ann', 'audio')).toBe(false);
		// A muted player still hears everyone else.
		expect(names(allowedTracks(mod, pubs, 'ann', everything('ann')))).toContain('bob:mic');
	});

	it('stops everyone receiving a camera the Storyteller turned off, but keeps the microphone', () => {
		const mod = moderate(newModeration(), members, 'bob', 'camera', true);
		const got = names(allowedTracks(mod, pubs, 'ann', everything('ann')));
		expect(got).toContain('bob:mic');
		expect(got).not.toContain('bob:cam');
	});

	it('takes a removed player out both ways: nothing to them and nothing from them', () => {
		const mod = moderate(newModeration(), members, 'ann', 'remove', true);
		expect(isRemoved(mod, 'ann')).toBe(true);
		expect(allowedTracks(mod, pubs, 'ann', everything('ann'))).toEqual([]);
		expect(names(allowedTracks(mod, pubs, 'bob', everything('bob')))).toEqual([
			'storyteller:mic',
			'storyteller:cam'
		]);
	});

	it('undoes each switch, and changes nothing when it is already set', () => {
		const muted = moderate(newModeration(), members, 'ann', 'mute', true);
		expect(moderate(muted, members, 'ann', 'mute', true)).toBe(muted);
		expect(moderate(muted, members, 'ann', 'mute', false).muted).toEqual([]);
		const back = moderate(
			moderate(muted, members, 'bob', 'remove', true),
			members,
			'bob',
			'remove',
			false
		);
		expect(isRemoved(back, 'bob')).toBe(false);
	});

	it('never moderates the Storyteller or someone not in the room', () => {
		const mod = newModeration();
		expect(moderate(mod, members, STORYTELLER, 'mute', true)).toBe(mod);
		expect(moderate(mod, members, 'zed', 'remove', true)).toBe(mod);
	});

	it('moderates spectators too', () => {
		const mod = moderate(newModeration(), members, 'spec', 'mute', true);
		expect(mod.muted).toEqual(['spec']);
	});

	it('drops tracks whose speaker or kind it cannot find', () => {
		const stray: WantedTrack = { speaker: 'gone', track: 'mic', sessionId: 'x' };
		expect(allowedTracks(newModeration(), pubs, 'ann', [stray])).toEqual([]);
	});
});

// Trevor, 2026-12-22: "Storyteller should allow setting to mute non nominators or nominated".
describe('call moderation: who can talk in a nomination', () => {
	const seatOf = { ann: 's1', bob: 's2', cat: 's3' };
	const pair = { nominator: 's1' as SeatId, nominee: 's2' as SeatId };
	const accusation = { ...pair, counted: 0 };
	const defence = { ...accusation, defending: true as const };
	const count = { ...defence, counted: 1 };
	const set = (
		part: TalkPart,
		choice?: TalkChoice,
		{ by = STORYTELLER, mod = newModeration() }: { by?: string; mod?: VoiceModeration } = {}
	) => applyModeration(mod, members, by, { type: 'voice-nomination-talk', part, choice }, 0);
	/** Trevor's own case: each has the floor in turn, then everyone. */
	const turns = set('defence', 'nominee', { mod: set('accusation', 'nominator') });
	const everybody = [STORYTELLER, 'ann', 'bob', 'cat', 'spec'];
	const heardIn = (mod: VoiceModeration, vote: typeof accusation) =>
		everybody.filter((who) =>
			moderationAllows(moderationNow(mod, vote, seatOf), 'zoe', who, 'audio')
		);

	it('lets each part be heard by its own choice, and the Storyteller always', () => {
		expect(heardIn(turns, accusation)).toEqual([STORYTELLER, 'ann']);
		expect(heardIn(turns, defence)).toEqual([STORYTELLER, 'bob']);
		expect(heardIn(turns, count)).toEqual(everybody);
		expect(heardIn(set('accusation', 'pair'), accusation)).toEqual([STORYTELLER, 'ann', 'bob']);
		expect(heardIn(set('vote', 'pair'), count)).toEqual([STORYTELLER, 'ann', 'bob']);
		expect(heardIn(set('vote', 'host'), count)).toEqual([STORYTELLER]);
	});

	it('mutes voices only: everyone still hears and is seen', () => {
		const mod = moderationNow(turns, accusation, seatOf);
		expect(moderationAllows(mod, 'cat', 'ann', 'audio')).toBe(true);
		expect(moderationAllows(mod, 'ann', 'cat', 'video')).toBe(true);
	});

	it('does nothing with no nomination open, or in a part that is everyone’s', () => {
		expect(moderationNow(turns, undefined, seatOf)).toBe(turns);
		expect(moderationNow(turns, count, seatOf)).toBe(turns);
		expect(moderationNow(undefined, accusation, seatOf)).toBeUndefined();
	});

	it('keeps someone the Storyteller muted muted, even in their own part', () => {
		expect(heardIn(moderate(turns, members, 'bob', 'mute', true), defence)).toEqual([STORYTELLER]);
	});

	it('is the Storyteller’s alone, and outlasts the call', () => {
		expect(set('vote', 'host', { by: 'ann', mod: turns })).toBe(turns);
		expect(set('defence', 'nominee', { mod: turns })).toBe(turns);
		expect(set('accusation', undefined, { mod: turns }).talk).toEqual({ defence: 'nominee' });
		expect(set('accusation', undefined, { mod: set('accusation', 'pair') })).toEqual(
			newModeration()
		);
		expect(afterCall(moderate(turns, members, 'ann', 'mute', true))).toEqual(turns);
		expect(afterCall(moderate(newModeration(), members, 'ann', 'mute', true))).toBeUndefined();
	});

	it('tells every device who can talk, naming the part when it says more', () => {
		const mod = moderationNow(turns, accusation, seatOf);
		const cat = moderationView(mod, members, 'cat');
		expect(cat).toEqual({
			heard: [STORYTELLER, 'ann'],
			talking: { part: 'accusation', seats: ['s1'] },
			talk: { accusation: 'nominator', defence: 'nominee' },
			quiet: true
		});
		expect(moderationView(mod, members, 'ann').quiet).toBeUndefined();
		expect(marksOf(cat, 'cat').muted).toBe(true);
		expect(marksOf(cat, 'ann').muted).toBe(false);
		// Muting one person is still its own switch.
		expect(heldOf(moderationView(mod, members, STORYTELLER), 'cat').muted).toBe(false);
		// The same two through both parts: there is no part to tell them.
		const both = set('defence', 'pair', { mod: set('accusation', 'pair') });
		expect(moderationNow(both, accusation, seatOf)?.talking).toEqual({ seats: ['s1', 's2'] });
	});

	it('reads the message only with a choice its part has', () => {
		const message = { type: 'voice-nomination-talk', part: 'vote', choice: 'host' };
		expect(parseModerationMessage(message)).toEqual(message);
		expect(parseModerationMessage({ ...message, choice: undefined })).toEqual({
			type: 'voice-nomination-talk',
			part: 'vote'
		});
		expect(parseModerationMessage({ ...message, choice: 'nominator' })).toBeNull();
		expect(parseModerationMessage({ ...message, part: 'dusk' })).toBeNull();
	});
});

describe('call moderation: reporting a camera', () => {
	it('collects each phone once and shows the Storyteller a count, never who reported', () => {
		let mod = reportCamera(newModeration(), members, 'bob', 'ann', 100);
		mod = reportCamera(mod, members, 'bob', 'ann', 200);
		mod = reportCamera(mod, members, 'spec', 'ann', 300);
		expect(mod.reports).toEqual([{ memberId: 'ann', reporters: ['bob', 'spec'], at: 100 }]);
		expect(moderationView(mod, members, STORYTELLER).reports).toEqual([
			{ memberId: 'ann', count: 2, at: 100 }
		]);
		expect(moderationView(mod, members, 'cat')).toEqual({});
	});

	it("ignores reports of one's own camera, the Storyteller's, a stranger's or by a stranger", () => {
		const mod = newModeration();
		expect(reportCamera(mod, members, 'ann', 'ann', 1)).toBe(mod);
		expect(reportCamera(mod, members, 'ann', STORYTELLER, 1)).toBe(mod);
		expect(reportCamera(mod, members, 'ann', 'zed', 1)).toBe(mod);
		expect(reportCamera(mod, members, 'zed', 'ann', 1)).toBe(mod);
		expect(reportCamera(mod, members, 'ann', 42, 1)).toBe(mod);
	});

	it('settles the report when the Storyteller turns that camera off', () => {
		let mod = reportCamera(newModeration(), members, 'bob', 'ann', 1);
		mod = moderate(mod, members, 'ann', 'camera', true);
		expect(mod.reports).toEqual([]);
		expect(reportCamera(mod, members, 'cat', 'ann', 2)).toBe(mod);
	});

	it('lets a camera stand: its reports go, and it cannot be reported again', () => {
		let mod = reportCamera(newModeration(), members, 'bob', 'ann', 1);
		mod = allowCamera(mod, 'ann');
		expect(mod.reports).toEqual([]);
		expect(mod.allowed).toEqual(['ann']);
		expect(reportCamera(mod, members, 'cat', 'ann', 2)).toBe(mod);
		expect(allowCamera(mod, 'bob')).toBe(mod);
	});

	it('takes a report of a shared screen apart from the camera, until its owner shares again', () => {
		let mod = reportCamera(newModeration(), members, 'bob', 'ann', 1);
		mod = reportCamera(mod, members, 'bob', 'ann', 2, true);
		expect(moderationView(mod, members, STORYTELLER).reports).toEqual([
			{ memberId: 'ann', count: 1, at: 1 },
			{ memberId: 'ann', screen: true, count: 1, at: 2 }
		]);
		const stands = allowCamera(mod, 'ann', true);
		expect(stands.reports).toHaveLength(1);
		expect(reportCamera(stands, members, 'cat', 'ann', 3, true)).toBe(stands);
		const again = reportCamera(newScreenOf(stands, 'ann'), members, 'cat', 'ann', 3, true);
		expect(again.reports).toHaveLength(2);
		// Turning the camera off stops the screen too.
		expect(moderate(mod, members, 'ann', 'camera', true).reports).toEqual([]);
		expect(
			parseModerationMessage({ type: 'voice-camera-report', member: 'ann', screen: true })
		).toEqual({ type: 'voice-camera-report', member: 'ann', screen: true });
	});

	it('keeps at most MAX_CAMERA_REPORTS cameras waiting', () => {
		const many: VoiceMember[] = Array.from({ length: MAX_CAMERA_REPORTS + 2 }, (_, i) => ({
			memberId: `m${i}`,
			seated: true
		}));
		let mod = newModeration();
		for (let i = 1; i < many.length; i++) mod = reportCamera(mod, many, 'm0', `m${i}`, i);
		expect(mod.reports).toHaveLength(MAX_CAMERA_REPORTS);
	});

	it('hides reports of people who have left the room', () => {
		const mod = reportCamera(newModeration(), members, 'bob', 'ann', 1);
		const left = members.filter((m) => m.memberId !== 'ann');
		expect(moderationView(mod, left, STORYTELLER).reports).toEqual([]);
	});
});

describe('call moderation: what each device is told', () => {
	it('tells a player only what was done to them', () => {
		let mod: VoiceModeration = moderate(newModeration(), members, 'ann', 'mute', true);
		mod = moderate(mod, members, 'ann', 'camera', true);
		mod = moderate(mod, members, 'bob', 'remove', true);
		expect(moderationView(mod, members, 'ann')).toEqual({ muted: true, cameraOff: true });
		expect(moderationView(mod, members, 'bob')).toEqual({ removed: true });
		expect(moderationView(mod, members, STORYTELLER).all).toEqual({
			muted: ['ann'],
			cameraOff: ['ann'],
			removed: ['bob']
		});
	});

	it("reads one member's switches from the Storyteller's view, and none from a player's", () => {
		let mod: VoiceModeration = moderate(newModeration(), members, 'ann', 'mute', true);
		mod = moderate(mod, members, 'bob', 'remove', true);
		const view = moderationView(mod, members, STORYTELLER);
		expect(heldOf(view, 'ann')).toEqual({ muted: true, cameraOff: false, removed: false });
		expect(heldOf(view, 'bob')).toEqual({ muted: false, cameraOff: false, removed: true });
		expect(heldOf(moderationView(mod, members, 'ann'), 'ann')).toEqual({
			muted: false,
			cameraOff: false,
			removed: false
		});
	});
});

describe('call moderation: messages', () => {
	it('reads well-formed messages and refuses the rest', () => {
		expect(
			parseModerationMessage({ type: 'voice-moderate', member: 'ann', action: 'mute', on: true })
		).toEqual({ type: 'voice-moderate', member: 'ann', action: 'mute', on: true });
		expect(parseModerationMessage({ type: 'voice-camera-report', member: 'ann' })).toEqual({
			type: 'voice-camera-report',
			member: 'ann'
		});
		expect(
			parseModerationMessage({ type: 'voice-moderate', member: 'ann', action: 'ban', on: true })
		).toBeNull();
		expect(
			parseModerationMessage({ type: 'voice-moderate', member: 'ann', action: 'mute' })
		).toBeNull();
		expect(parseModerationMessage({ type: 'voice-camera-allow' })).toBeNull();
		expect(parseModerationMessage({ type: 'voice-move', member: 'ann' })).toBeNull();
		expect(parseModerationMessage(null)).toBeNull();
	});

	it('lets only the Storyteller moderate, and only others report', () => {
		const mute = { type: 'voice-moderate', member: 'bob', action: 'mute', on: true } as const;
		const mod = newModeration();
		expect(applyModeration(mod, members, 'ann', mute, 1)).toBe(mod);
		expect(applyModeration(mod, members, STORYTELLER, mute, 1).muted).toEqual(['bob']);
		const report = { type: 'voice-camera-report', member: 'bob' } as const;
		expect(applyModeration(mod, members, STORYTELLER, report, 1)).toBe(mod);
		expect(applyModeration(mod, members, 'ann', report, 1).reports).toHaveLength(1);
		const allow = { type: 'voice-camera-allow', member: 'bob' } as const;
		const reported = applyModeration(mod, members, 'ann', report, 1);
		expect(applyModeration(reported, members, 'ann', allow, 2)).toBe(reported);
		expect(applyModeration(reported, members, STORYTELLER, allow, 2).allowed).toEqual(['bob']);
	});
});

describe("a group's owner in its voice channel", () => {
	const there: VoiceMember[] = [
		{ memberId: 'ann', seated: true, runs: true, avoids: ['cat'] },
		{ memberId: 'bob', seated: true },
		{ memberId: 'cat', seated: true }
	];
	const mute = (by: string, member: string) =>
		applyModeration(
			newModeration(),
			there,
			by,
			{ type: 'voice-moderate', member, action: 'mute', on: true },
			1
		);

	it('mutes people, whom nobody else can, and is never muted', () => {
		expect(mute('ann', 'bob').muted).toEqual(['bob']);
		expect(mute('bob', 'cat').muted).toEqual([]);
		expect(mute('ann', 'ann').muted).toEqual([]);
	});

	it('is told of nobody they never meet', () => {
		const both = { ...newModeration(), muted: ['bob', 'cat'] };
		expect(moderationView(both, there, 'ann').all?.muted).toEqual(['bob']);
	});
});
