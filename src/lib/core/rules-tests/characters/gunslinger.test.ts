/**
 * Gunslinger: the rules tests a tests file can't express yet.
 *
 * Wiki: https://wiki.bloodontheclocktower.com/Gunslinger
 *
 * The rest are in src/lib/core/data/rules/gunslinger.tests.json (M100). These two record who
 * voted on the day's latest nomination (`RecordVotes` names the nomination by its entry id,
 * which a tests file has no way to name), so they stay here until the format can.
 */
import { describe, expect, it } from 'vitest';
import { dayUseDeath } from '#lib/core/rules/day/day-claims.ts';
import { scenario } from '#lib/core/testing/scenario.ts';
import { validDeathCauses } from '#lib/core/rules/abilities/death-causes.ts';
import { latest, votes } from '#lib/core/testing/votes.ts';

describe('Gunslinger', () => {
	describe('How to Run (https://wiki.bloodontheclocktower.com/Gunslinger#How_to_Run)', () => {
		const cast = ['gunslinger', 'chef', 'imp', 'monk', 'poisoner', 'empath'];
		const table = () =>
			scenario(cast).do((at) => ({
				type: 'SetAlignment',
				seatId: at.seat('gunslinger'),
				alignment: 'good'
			}));

		it('kills the chosen voter by day, but not a voter who is already dead', () => {
			// Wiki: "If so, the Gunslinger points at any player who voted for this execution. The
			// chosen player dies."
			const s = table().dies('empath', 'imp').nominate('chef', 'imp');
			const voted = votes(s, 'monk', 'empath');
			const causes = validDeathCauses(voted.game, voted.seat('monk'), voted.characters, {
				day: true
			});
			expect(causes).toContainEqual(expect.objectContaining({ cause: 'gunslinger', flags: [] }));
			expect(dayUseDeath(voted.game, 'gunslinger', voted.seat('monk'), voted.characters)).toBe(
				'dies'
			);
			expect(dayUseDeath(voted.game, 'gunslinger', voted.seat('empath'), voted.characters)).toBe(
				'no'
			);
		});

		it('keeps who voted on the nomination, so the Storyteller can check the choice', () => {
			// Wiki: "When the Gunslinger wants to use their ability, you may need to ask all players who
			// voted to raise their hand again, so the Gunslinger doesn’t accidentally choose a player
			// that didn’t vote."
			const s = votes(table().nominate('chef', 'imp'), 'monk', 'poisoner');
			expect(latest(s).votes?.voters).toEqual([s.seat('monk'), s.seat('poisoner')]);
		});
	});
});
