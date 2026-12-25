/**
 * Two Storytellers (`twoStorytellers`): Two Bartenders. One
 * lies about ability information, the players pick which one they go to, and they may switch
 * once.
 */
import { describe, expect, it } from 'vitest';
import { infoPicker } from '#lib/core/rules/night/info/picker.ts';
import { savantSituation } from '#lib/core/rules/savant/savant.ts';
import {
	storytellerName,
	storytellerVisit,
	switchedPair,
	twoStorytellersBy
} from './storytellers.ts';
import { scenario } from '#lib/core/testing/scenario.ts';

const cast = ['cardcounter', 'apothecary', 'outlaw', 'pianoplayer', 'snakeoilseller'];

describe('two Storytellers', () => {
	it('needs a rule character with the rule in play', () => {
		const s = scenario(cast);
		expect(twoStorytellersBy(s.game, s.characters)).toBeUndefined();
		expect(twoStorytellersBy(s.rule('twobartenders').game, s.characters)).toBe('twobartenders');
	});

	it('the truthful Storyteller gives normal information', () => {
		const s = scenario(cast)
			.rule('twobartenders')
			.do({ type: 'SetStorytellers', liar: 1 }, (at) => ({
				type: 'SetStorytellerVisit',
				seatId: at.seat('cardcounter'),
				storyteller: 0
			}));
		expect(storytellerVisit(s.game, s.seat('cardcounter'), s.characters)).toEqual({
			storyteller: 0,
			lies: false,
			by: 'twobartenders'
		});
		const picker = infoPicker(s.game, s.seat('cardcounter'), 'cardcounter', s.characters)!;
		expect(picker.mustBeFalse).toBeUndefined();
	});

	it('the liar can still say anything to a drunk or poisoned player', () => {
		const s = scenario(cast)
			.rule('twobartenders')
			.poisoned('cardcounter')
			.do({ type: 'SetStorytellers', liar: 1 }, (at) => ({
				type: 'SetStorytellerVisit',
				seatId: at.seat('cardcounter'),
				storyteller: 1
			}));
		const picker = infoPicker(s.game, s.seat('cardcounter'), 'cardcounter', s.characters)!;
		expect(picker).toMatchObject({ unreliable: 'poisoned', anyAllowed: true });
		expect(savantSituation(s.game, s.seat('snakeoilseller'), s.characters).mode).toBe('one-each');
	});

	it('a Snake Oil Seller who goes to the liar hears two false statements', () => {
		const s = scenario(cast)
			.rule('twobartenders')
			.do({ type: 'SetStorytellers', liar: 0 }, (at) => ({
				type: 'SetStorytellerVisit',
				seatId: at.seat('snakeoilseller'),
				storyteller: 0
			}));
		expect(savantSituation(s.game, s.seat('snakeoilseller'), s.characters)).toMatchObject({
			mode: 'both-false',
			falseBy: 'twobartenders',
			storyteller: { lies: true }
		});
	});

	it('nothing changes until the Storyteller says who lies', () => {
		const s = scenario(cast)
			.rule('twobartenders')
			.do((at) => ({
				type: 'SetStorytellerVisit',
				seatId: at.seat('cardcounter'),
				storyteller: 1
			}));
		expect(storytellerVisit(s.game, s.seat('cardcounter'), s.characters)).toEqual({
			storyteller: 1,
			by: 'twobartenders'
		});
		expect(
			infoPicker(s.game, s.seat('cardcounter'), 'cardcounter', s.characters)!.mustBeFalse
		).toBeUndefined();
	});

	it('visits are for one day', () => {
		const s = scenario(cast)
			.rule('twobartenders')
			.do((at) => ({ type: 'SetStorytellerVisit', seatId: at.seat('cardcounter'), storyteller: 1 }))
			.newDay();
		expect(storytellerVisit(s.game, s.seat('cardcounter'), s.characters)).toBeUndefined();
	});

	it('switching swaps the liar, and a second switch only warns', () => {
		expect(switchedPair({ names: ['Ben', 'Lachlan'], liar: 1 })).toEqual({
			names: ['Ben', 'Lachlan'],
			liar: 0,
			switched: true
		});
		const s = scenario(cast)
			.rule('twobartenders')
			.do({ type: 'SetStorytellers', liar: 1 }, { type: 'SwitchStorytellers' })
			.do({ type: 'SwitchStorytellers' });
		expect(s.game.storytellerPair).toEqual({ liar: 1, switched: true });
		expect(s.session.log.entries.at(-1)?.warnings?.map((w) => w.code)).toContain(
			'already-switched'
		);
	});

	it('names are optional', () => {
		expect(storytellerName(undefined, 0)).toBeUndefined();
		expect(storytellerName({ names: ['Ben', ' '] }, 1)).toBeUndefined();
		expect(storytellerName({ names: ['Ben', 'Lachlan'] }, 0)).toBe('Ben');
	});
});
