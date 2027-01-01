import { describe, expect, it } from 'vitest';
import { newVoiceState, STORYTELLER, TOWN, voiceView } from '#lib/core/sync/room-voice.ts';
import type { VoiceView } from '#lib/core/sync/room-voice.ts';
import { alongAt, awaySeats, camerasSeenOutside, closedTo, peopleAt, placeOf } from './where.ts';

const ids = ['ana', 'ben', 'cat', 'dev'];
const members = ids.map((memberId, seat) => ({ memberId, seated: true, seat }));
const porch = { id: 'porch', name: 'Porch', cap: 2 };
const voice = {
	...newVoiceState(),
	rooms: [porch, { id: 'cellar', name: 'Cellar' }],
	at: { ben: 'porch', cat: 'cellar' }
};
const call = (you: string, view: VoiceView = voiceView(voice, members, you)) => ({
	view,
	you,
	names: { ana: 'Ana', ben: 'Ben', cat: 'Cat', dev: 'Dev', sam: 'Sam' },
	seats: { dev: 's4', cat: 's3', ben: 's2', ana: 's1' },
	noStoryteller: false
});

describe('who is where by day', () => {
	it('lists each place, and Town for everyone else at the table', () => {
		expect(peopleAt(call('ana'), 'porch')).toEqual(['ben']);
		// Sam only watches the game.
		expect(peopleAt(call('ana'), TOWN)).toEqual([STORYTELLER, 'ana', 'dev']);
		expect(placeOf(call('ana').view, 'cat')?.name).toBe('Cellar');
		expect(placeOf(call('ana').view, 'dev')).toBeUndefined();
	});

	it('lists every Storyteller, and counts none of them as a player', () => {
		const riley = 'storyteller:riley';
		const names = { ...call('ana').names, [riley]: 'Riley' };
		expect(peopleAt({ ...call('ana'), names }, TOWN)).toEqual([STORYTELLER, riley, 'ana', 'dev']);
		const view = voiceView({ ...voice, at: { ben: 'porch', [riley]: 'porch' } }, members, 'ana');
		expect(peopleAt({ ...call('ana', view), names }, 'porch')).toEqual([riley, 'ben']);
		expect(closedTo(view, porch)).toBeUndefined();
	});

	it('leaves out people in a private talk this device was told of', () => {
		const others = [{ id: 'talk-1', people: ['ben', 'dev'], since: 1 }];
		const view: VoiceView = { ...call('ana').view, talks: { others } };
		expect(peopleAt(call('ana', view), 'porch')).toEqual([]);
		expect(peopleAt(call('ana', view), TOWN)).toEqual([STORYTELLER, 'ana']);
		expect(awaySeats(call('ana', view))).toEqual(new Set(['s4', 's3', 's2']));
	});

	it('has a follower where their player took them, and not among the people there', () => {
		const people = [...members, { memberId: 'sam', seated: false, alongRooms: 'ben' }];
		const view = voiceView({ ...voice, cleared: { sam: ['ben'] } }, people, 'sam');
		expect(placeOf(view, 'sam')?.name).toBe('Porch');
		expect(peopleAt(call('sam', view), 'porch')).toEqual(['ben']);
		expect(alongAt(view, 'porch')).toEqual(['sam']);
		expect(alongAt(view, 'cellar')).toEqual([]);
	});

	it('marks the seats of people somewhere else than you', () => {
		expect(awaySeats(call('ana'))).toEqual(new Set(['s3', 's2']));
		expect(awaySeats(call('ben'))).toEqual(new Set(['s3']));
	});

	it('says when everyone elsewhere sees the cameras of a place or a private talk', () => {
		const { view } = call('ana');
		const seen = (rules: Partial<VoiceView['communication']>, video = true) => {
			const communication = { ...view.communication, ...rules };
			const told = { ...call('ana', { ...view, communication }), room: { voice: true, video } };
			return [camerasSeenOutside(told, 'place'), camerasSeenOutside(told, 'talk')];
		};
		expect(seen({ placesSeen: 'video', talksDay: 'shown' })).toEqual([true, false]);
		expect(seen({ placesSeen: 'hidden', talksDay: 'video' })).toEqual([false, true]);
		expect(seen({ placesSeen: 'video', talksDay: 'video' }, false)).toEqual([false, false]);
	});

	it('says why a place can’t be entered, not counting the Storyteller', () => {
		const at = (people: string[]) => ({ ...call('ana').view, people: { porch: people } });
		expect(closedTo(at(['ben', STORYTELLER]), porch)).toBeUndefined();
		expect(closedTo(at(['ben', 'cat']), porch)).toBe('full');
		expect(closedTo(at([]), { ...porch, locked: true })).toBe('locked');
		// Kept from a player, who is told only that it's full.
		expect(closedTo({ ...at([]), unseen: { full: ['porch'] } }, porch)).toBe('full');
	});
});
