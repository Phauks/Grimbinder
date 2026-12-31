import { describe, expect, it } from 'vitest';
import { seatProfile, type GrimSource } from './player-grim-town.ts';

const words = { pronouns: 'she/her', flavour: 'Here for the bluffs.' };
/** A phone in a room where Ana, on seat `a`, shows her pronouns. */
const phone = (seatId?: string) =>
	({
		town: undefined,
		player: { view: { me: { seatId }, profiles: { a: words } } },
		code: 'ABCD',
		display: false
	}) as unknown as GrimSource;

describe('the pronouns under a name (Trevor, 2026-12-31)', () => {
	it('show to a seated player, and not to a spectator, who still finds them in the profile', () => {
		expect(seatProfile(phone('b'), 'a').pronouns).toBe('she/her');
		const spectator = seatProfile(phone(), 'a');
		expect(spectator.pronouns).toBeUndefined();
		expect(spectator.words).toEqual(words);
	});

	it('show on Public Town, without the flags', () => {
		const town = { seats: [], roomCode: 'ABCD', profiles: { a: words } };
		const seat = seatProfile({ town, player: undefined, code: 'ABCD', display: true }, 'a');
		expect(seat).toEqual({ words, pronouns: 'she/her' });
	});
});
