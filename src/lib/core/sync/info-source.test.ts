import { describe, expect, it } from 'vitest';
import type { NightStep } from '#lib/core/rules/night/night-order.ts';
import { scenario, type Scenario, type SeatRef } from '#lib/core/testing/scenario.ts';
import { infoSource } from './info-source.ts';

/** A character's own night step, or one for an ability gained by `via`'s rules. */
function step(s: Scenario, id: string, gained?: { by: SeatRef; via?: string }): NightStep {
	return {
		id,
		kind: 'character',
		character: s.characters.get(id),
		afterDawn: false,
		placement: 'night-sheet',
		notes: [],
		...(gained
			? {
					gained: {
						seatId: s.seat(gained.by),
						characterId: id,
						status: 'has-ability',
						...(gained.via ? { via: gained.via } : {})
					}
				}
			: {})
	} as NightStep;
}
const source = (s: Scenario, at: NightStep, to: SeatRef) =>
	infoSource(s.game, at, s.seat(to), s.characters);

describe('the character a card names as its source', () => {
	it('is the player’s own', () => {
		const s = scenario(['chef', 'imp', 'empath']);
		expect(source(s, step(s, 'chef'), 'chef')).toBe('chef');
	});

	it('is the one a Drunk, a Marionette or a Lunatic believes they are', () => {
		const drunk = scenario(['chef', 'imp', 'empath']).reminder('chef', 'drunk', 'Is The Drunk');
		expect(source(drunk, step(drunk, 'chef'), 'chef')).toBe('chef');
		const marionette = scenario(['chef', 'imp', 'empath']).reminder(
			'chef',
			'marionette',
			'Is The Marionette'
		);
		expect(source(marionette, step(marionette, 'chef'), 'chef')).toBe('chef');
		// No bag tile says which Demon this Lunatic was shown, so nothing is said at all.
		const lunatic = scenario(['lunatic', 'imp', 'empath']);
		expect(source(lunatic, step(lunatic, 'lunatic'), 'lunatic')).toBeUndefined();
	});

	it('is never named to a Cannibal or an Amnesiac', () => {
		const s = scenario(['cannibal', 'amnesiac', 'imp', 'chef']);
		expect(source(s, step(s, 'cannibal'), 'cannibal')).toBeUndefined();
		expect(source(s, step(s, 'amnesiac'), 'amnesiac')).toBeUndefined();
		for (const who of ['cannibal', 'amnesiac'])
			expect(source(s, step(s, 'chef', { by: who, via: who }), who)).toBeUndefined();
	});

	it('is the gained character when the player knows which it is', () => {
		// No Drunk on the script: with one, a Hermit may think they are someone else.
		const cast = ['philosopher', 'pixie', 'hermit', 'imp', 'boffin'];
		const entries = [...cast, 'chef'].map((id) => ({ kind: 'official' as const, id }));
		const s = scenario(cast, { script: { entries } });
		for (const who of ['philosopher', 'pixie', 'hermit'])
			expect(source(s, step(s, 'chef', { by: who, via: who }), who)).toBe('chef');
		expect(source(s, step(s, 'chef', { by: 'imp', via: 'boffin' }), 'imp')).toBe('chef');
	});

	it('is not named for an ability the Storyteller gave by hand', () => {
		const s = scenario(['empath', 'imp', 'chef']);
		expect(source(s, step(s, 'chef', { by: 'empath' }), 'empath')).toBeUndefined();
	});

	it('is not named to a player another character’s step wakes', () => {
		const s = scenario(['eviltwin', 'chef', 'widow', 'imp', 'barber']);
		for (const id of ['eviltwin', 'widow', 'barber'])
			expect(source(s, step(s, id), 'chef')).toBeUndefined();
	});

	it('says nothing while the Tor hides everyone’s character', () => {
		const s = scenario(['chef', 'imp', 'empath']).rule('tor');
		expect(source(s, step(s, 'chef'), 'chef')).toBeUndefined();
	});

	it('names a Traveller’s own character, which everyone knows', () => {
		const s = scenario(['chef', 'imp', 'barista']);
		expect(source(s, step(s, 'barista'), 'barista')).toBe('barista');
	});

	it('adds nothing to a step that tells a player their new character', () => {
		const s = scenario(['chef', 'imp', 'empath']);
		const at = { ...step(s, 'chef'), changed: { seatId: s.seat('chef'), characterId: 'chef' } };
		expect(source(s, at, 'chef')).toBeUndefined();
	});
});
