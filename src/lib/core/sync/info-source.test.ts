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
		const s = scenario(['cardcounter', 'outlaw', 'pianoplayer']);
		expect(source(s, step(s, 'cardcounter'), 'cardcounter')).toBe('cardcounter');
	});

	it('is the one a Drunk, a Patsy or a Pretender believes they are', () => {
		const drunk = scenario(['cardcounter', 'outlaw', 'pianoplayer']).reminder(
			'cardcounter',
			'impostor',
			'Is The Impostor'
		);
		expect(source(drunk, step(drunk, 'cardcounter'), 'cardcounter')).toBe('cardcounter');
		const patsy = scenario(['cardcounter', 'outlaw', 'pianoplayer']).reminder(
			'cardcounter',
			'patsy',
			'Is The Patsy'
		);
		expect(source(patsy, step(patsy, 'cardcounter'), 'cardcounter')).toBe('cardcounter');
		// No bag tile says which Demon this Pretender was shown, so nothing is said at all.
		const pretender = scenario(['pretender', 'outlaw', 'pianoplayer']);
		expect(source(pretender, step(pretender, 'pretender'), 'pretender')).toBeUndefined();
	});

	it('is never named to a Buzzard or an Stranger to Myself', () => {
		const s = scenario(['buzzard', 'strangertomyself', 'outlaw', 'cardcounter']);
		expect(source(s, step(s, 'buzzard'), 'buzzard')).toBeUndefined();
		expect(source(s, step(s, 'strangertomyself'), 'strangertomyself')).toBeUndefined();
		for (const who of ['buzzard', 'strangertomyself'])
			expect(source(s, step(s, 'cardcounter', { by: who, via: who }), who)).toBeUndefined();
	});

	it('is the gained character when the player knows which it is', () => {
		// No Drunk on the script: with one, a Mountain Man may think they are someone else.
		const cast = ['jackofalltrades', 'understudy', 'mountainman', 'outlaw', 'gunsmith'];
		const entries = [...cast, 'cardcounter'].map((id) => ({ kind: 'official' as const, id }));
		const s = scenario(cast, { script: { entries } });
		for (const who of ['jackofalltrades', 'understudy', 'mountainman'])
			expect(source(s, step(s, 'cardcounter', { by: who, via: who }), who)).toBe('cardcounter');
		expect(source(s, step(s, 'cardcounter', { by: 'outlaw', via: 'gunsmith' }), 'outlaw')).toBe(
			'cardcounter'
		);
	});

	it('is not named for an ability the Storyteller gave by hand', () => {
		const s = scenario(['pianoplayer', 'outlaw', 'cardcounter']);
		expect(source(s, step(s, 'cardcounter', { by: 'pianoplayer' }), 'pianoplayer')).toBeUndefined();
	});

	it('is not named to a player another character’s step wakes', () => {
		const s = scenario(['rival', 'cardcounter', 'blacklace', 'outlaw', 'dentist']);
		for (const id of ['rival', 'blacklace', 'dentist'])
			expect(source(s, step(s, id), 'cardcounter')).toBeUndefined();
	});

	it('says nothing while the Blank Cards hides everyone’s character', () => {
		const s = scenario(['cardcounter', 'outlaw', 'pianoplayer']).rule('blankcards');
		expect(source(s, step(s, 'cardcounter'), 'cardcounter')).toBeUndefined();
	});

	it('names a Traveller’s own character, which everyone knows', () => {
		const s = scenario(['cardcounter', 'outlaw', 'coffeewagon']);
		expect(source(s, step(s, 'coffeewagon'), 'coffeewagon')).toBe('coffeewagon');
	});

	it('adds nothing to a step that tells a player their new character', () => {
		const s = scenario(['cardcounter', 'outlaw', 'pianoplayer']);
		const at = {
			...step(s, 'cardcounter'),
			changed: { seatId: s.seat('cardcounter'), characterId: 'cardcounter' }
		};
		expect(source(s, at, 'cardcounter')).toBeUndefined();
	});
});
