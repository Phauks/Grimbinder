/**
 * A death caused by an ability a player's own character gives them without a token
 * (`givesAbility` to `self`, `deathCause.kind: gained-ability`), M15i. The Stranger to Myself's ability is
 * whatever the Storyteller chose: a death it
 * causes is the Stranger to Myself's, and once that ability is picked in the seat's menu it is offered
 * only where that ability could have killed.
 */
import { describe, expect, it } from 'vitest';
import { scenario } from '#lib/core/testing/scenario.ts';
import { validDeathCauses } from './death-causes.ts';

// Seating: Ana Stranger to Myself, Ben Outlaw, Cat Card Counter, Dan Piano Player.
const game = () =>
	scenario(['strangertomyself', 'outlaw', 'cardcounter', 'pianoplayer', 'apothecary']);
const holding = (characterId: string) =>
	game().do((s) => ({
		type: 'SetHeldAbility',
		seatId: s.seat('strangertomyself'),
		via: 'strangertomyself',
		characterId
	}));
const strangertomyself = (s: ReturnType<typeof game>, victim: string) =>
	validDeathCauses(s.game, s.seat(victim), s.characters).find(
		(c) => c.cause === 'strangertomyself'
	);

describe('death cause of a held ability', () => {
	it('offers the Stranger to Myself for any death while its ability is not recorded', () => {
		const s = game();
		expect(strangertomyself(s, 'cardcounter')).toMatchObject({ kind: 'gained-ability' });
		expect(strangertomyself(s, 'cardcounter')?.gained).toBeUndefined();
	});

	it('records a death by the ability it holds as the Stranger to Myself’s, shown with that ability', () => {
		const s = holding('gunfighter');
		expect(strangertomyself(s, 'outlaw')).toMatchObject({
			kind: 'gained-ability',
			gained: 'gunfighter'
		});
		// The Gunfighter's shot kills only a player who registers as the Demon.
		expect(strangertomyself(s, 'cardcounter')).toBeUndefined();
	});

	it('offers it for its own death only, when the held ability only kills its holder', () => {
		const s = holding('dynamiter');
		expect(strangertomyself(s, 'strangertomyself')).toMatchObject({ gained: 'dynamiter' });
		expect(strangertomyself(s, 'cardcounter')).toBeUndefined();
	});

	it('leaves the Stranger to Myself out when the ability it holds never kills', () => {
		const s = holding('pianoplayer');
		expect(strangertomyself(s, 'cardcounter')).toBeUndefined();
		expect(strangertomyself(s, 'outlaw')).toBeUndefined();
	});

	it('still offers it, flagged, while the Stranger to Myself is poisoned now', () => {
		// It may have killed before it was poisoned.
		const s = holding('gunfighter').poisoned('strangertomyself');
		expect(strangertomyself(s, 'outlaw')).toMatchObject({
			gained: 'gunfighter',
			flags: [{ code: 'impaired', seatIds: [s.seat('strangertomyself')] }]
		});
	});
});
