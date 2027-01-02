import { describe, expect, it } from 'vitest';
import { newVoiceState, reaches, type VoiceMember, type VoiceState } from './room-voice.ts';
import { allowScreens, screenOf, startScreen } from './room-screens.ts';
import { followTowns, inEachCall, voiceFor, voiceIn, withVoiceIn } from './room-voice-towns.ts';

const SECOND = 'storyteller:second';
const seat = (memberId: string, place: number): VoiceMember => ({ memberId, seated: true, place });
const PEOPLE = [seat('ana', 0), seat('abe', 0), seat('bo', 1), seat('bea', 1)];
const OPEN = { [SECOND]: 1 };
const call = (voice: VoiceState = newVoiceState()) => followTowns(voice, PEOPLE, 2, OPEN);
const hears = (voice: VoiceState, who: string, people = PEOPLE) =>
	[...people.map((m) => m.memberId), 'storyteller', SECOND].filter((speaker) =>
		reaches(voice, people, who, speaker, 'voice')
	);

describe('the call of a room with several towns', () => {
	it('lets each town hear itself and the Storyteller who has it open', () => {
		expect(hears(call(), 'ana')).toEqual(['abe', 'storyteller']);
		expect(hears(call(), 'bo')).toEqual(['bea', SECOND]);
		expect(hears(call(), 'storyteller')).toEqual(['ana', 'abe']);
		expect(hears(call(), SECOND)).toEqual(['bo', 'bea']);
	});

	it('has a night in one town while the other talks', () => {
		const night = withVoiceIn(call(), 1, { ...voiceIn(call(), 1), phase: 'night' });
		expect(hears(night, 'bo')).toEqual([]);
		expect(hears(night, 'ana')).toEqual(['abe', 'storyteller']);
		expect(voiceFor(night, PEOPLE, 'bo').phase).toBe('night');
		expect(voiceFor(night, PEOPLE, 'ana').phase).toBe('day');
	});

	it('takes someone who moves out of the places of the town they left', () => {
		const rooms = [{ id: 'well', name: 'Well' }];
		const voice = call({ ...newVoiceState(), rooms, at: { ana: 'well', abe: 'well' } });
		expect(hears(voice, 'ana')).toEqual(['abe']);
		const moved = PEOPLE.map((m) => (m.memberId === 'ana' ? { ...m, place: 1 } : m));
		const after = followTowns(voice, moved, 2, OPEN);
		expect(hears(after, 'ana', moved)).toEqual(['bo', 'bea', SECOND]);
		expect(after.at).toEqual({ abe: 'well' });
	});

	it('shows a shared screen in its own town', () => {
		const voice = startScreen(allowScreens(call(), true)!, PEOPLE, 'bo')!;
		expect(screenOf(voice, PEOPLE, 'bea')).toBe('bo');
		expect(screenOf(voice, PEOPLE, SECOND)).toBe('bo');
		expect(screenOf(voice, PEOPLE, 'ana')).toBeUndefined();
	});

	it('is the same object while nothing changes, and one call again with one town', async () => {
		const voice = call();
		expect(followTowns(voice, PEOPLE, 2, OPEN)).toBe(voice);
		expect(await inEachCall(voice, (heard) => heard)).toBe(voice);
		expect(followTowns(newVoiceState(), PEOPLE, 1, {})).toEqual(newVoiceState());
		expect(followTowns(voice, PEOPLE, 1, {})).toEqual(newVoiceState());
	});
});
