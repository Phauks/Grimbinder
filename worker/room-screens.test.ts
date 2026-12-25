import { describe, expect, it } from 'vitest';
import { newModeration } from '../src/lib/core/sync/room-voice-moderation.ts';
import type { Publication } from '../src/lib/core/sync/room-voice-pulls.ts';
import { newVoiceState, STORYTELLER } from '../src/lib/core/sync/room-voice.ts';
import { screenChange, screenView, settledScreen } from './room-screens.ts';

const roster = ['ann', 'bob'].map((memberId) => ({ memberId, seated: true }));
const sends = (): Publication => ({
	sessionId: 's',
	tracks: [{ name: 'screen', kind: 'video', idle: true }]
});

describe('a screen message', () => {
	const pubs = (): Record<string, Publication> => ({
		ann: sends(),
		bob: { sessionId: 'b', tracks: [] }
	});
	const voice = { ...newVoiceState(), screens: true as const };

	it('starts for someone whose device can send one, and whoever runs the room can stop it', () => {
		const p = pubs();
		const next = screenChange(voice, roster, undefined, p, 'ann', {
			type: 'voice-screen',
			on: true
		})!;
		expect(next.screen).toBe('ann');
		expect(p.ann.screenOn).toBe(true);
		expect(screenView(next, roster, undefined, 'bob')).toEqual({
			screens: true,
			mayShare: true,
			screen: 'ann'
		});
		const stop = { type: 'voice-screen', on: false, member: 'ann' } as const;
		expect(screenChange(next, roster, undefined, p, 'bob', stop)).toBeUndefined();
		expect(p.ann.screenOn).toBe(true);
		expect(screenChange(next, roster, undefined, p, STORYTELLER, stop)!.screen).toBeUndefined();
		expect(p.ann.screenOn).toBeUndefined();
	});

	it('is refused from a device that sends none, or one whose camera the Storyteller turned off', () => {
		const on = { type: 'voice-screen', on: true } as const;
		expect(screenChange(voice, roster, undefined, pubs(), 'bob', on)).toBeUndefined();
		const mod = { ...newModeration(), cameraOff: ['ann'] };
		expect(screenChange(voice, roster, mod, pubs(), 'ann', on)).toBeUndefined();
		expect(screenView({ ...voice, screen: 'ann' }, roster, mod, 'ann')).toEqual({ screens: true });
		expect(screenView({ ...voice, screen: 'ann' }, roster, mod, 'bob').screen).toBeUndefined();
	});

	it('names nobody anything while screens are not allowed', () => {
		expect(screenView(newVoiceState(), roster, undefined, 'ann')).toEqual({});
	});

	it('stops when the Storyteller turns off that camera or takes them out of the call', () => {
		const next = screenChange(voice, roster, undefined, pubs(), 'ann', {
			type: 'voice-screen',
			on: true
		})!;
		expect(settledScreen(next, roster, newModeration())).toBe(next);
		for (const held of [{ cameraOff: ['ann'] }, { removed: ['ann'] }])
			expect(settledScreen(next, roster, { ...newModeration(), ...held }).screen).toBeUndefined();
	});
});
