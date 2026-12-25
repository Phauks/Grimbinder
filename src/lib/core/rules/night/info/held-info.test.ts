/**
 * One Day More's Signal Failure (https://beardytas.com/garden-of-djinn/one-day-more/). A Script
 * World Cup rule, not a character, so the tests quote the author's page.
 */
import { describe, expect, it } from 'vitest';
import { scenario } from '#lib/core/testing/scenario.ts';
import type { NightStep } from '#lib/core/rules/night/night-order.ts';
import { delaysDayInfo, delaysInfo, heldInfo, withHeldInfoSteps } from './held-info.ts';

const RULE = { except: ['lawyer'] };

describe('One Day More', () => {
	const base = scenario([
		'cardreader',
		'cardcounter',
		'lawyer',
		'oddity',
		'apothecary',
		'bodyhopper'
	]);

	// "The House Exceptions only affects character abilities containing 'know' or 'learn'." "The artist is
	// also immune."
	it('delays characters that learn information, but not the Lawyer or others', () => {
		const delays = (id: string) => delaysInfo(base.game, id, base.characters, RULE);
		expect(delays('cardreader')).toBe(true);
		expect(delays('cardcounter')).toBe(true);
		expect(delays('lawyer')).toBe(false);
		expect(delays('bodyhopper')).toBe(false);
		expect(delaysInfo(base.game, 'cardcounter', base.characters, undefined)).toBe(false);
	});

	// "There is a 24 hour delay impacting all characters with abilities that know or learn
	// information." The Snake Oil Seller learns things in the day, the Puzzle Box learns from a guess.
	it('delays day information too: the Snake Oil Seller and the Puzzle Box', () => {
		const day = scenario([
			'snakeoilseller',
			'puzzlebox',
			'lawyer',
			'cardcounter',
			'apothecary',
			'outlaw'
		]);
		const delays = (id: string) => delaysDayInfo(day.game, id, day.characters, RULE);
		expect(delays('snakeoilseller')).toBe(true);
		expect(delays('puzzlebox')).toBe(true);
		expect(delays('lawyer')).toBe(false);
		expect(delays('cardcounter')).toBe(false);
		expect(delaysDayInfo(day.game, 'snakeoilseller', day.characters, undefined)).toBe(false);
	});

	// "Information is backwards looking to when the ability was used." "a Card Reader who picks
	// the Oddity on night 2 learns a 'No' on night 3, even if the Oddity has since been Body Hopper
	// jumped to": what they get is what was recorded when the ability was used.
	it('gives tonight what was worked out last night, as it was then', () => {
		const night = base.do((at) => ({
			type: 'RecordNightInfo',
			seatId: at.seat('cardreader'),
			characterId: 'cardreader',
			text: 'No'
		}));
		expect(heldInfo(night.game, night.seat('cardreader'), 'cardreader', night.characters)).toEqual(
			[]
		);
		const next = night.newDay().becomes('oddity', 'bodyhopper');
		expect(
			heldInfo(next.game, next.seat('cardreader'), 'cardreader', next.characters).map((h) => h.text)
		).toEqual(['No']);
	});

	// "Droisoning only affects the receiving of information." "A Retired Ranger who dies sober on night 3 and
	// is droisoned on night 4 receives misinformation."
	it('marks it as possibly false when the player is drunk or poisoned on receiving it', () => {
		const recorded = base
			.do((at) => ({
				type: 'RecordNightInfo',
				seatId: at.seat('cardcounter'),
				characterId: 'cardcounter',
				text: 'Shown 1'
			}))
			.newDay();
		const sober = heldInfo(
			recorded.game,
			recorded.seat('cardcounter'),
			'cardcounter',
			recorded.characters
		);
		expect(sober.map((h) => [h.text, h.shows, h.impaired])).toEqual([['Shown 1', '1', false]]);
		const poisoned = recorded.poisoned('cardcounter');
		const now = heldInfo(
			poisoned.game,
			poisoned.seat('cardcounter'),
			'cardcounter',
			poisoned.characters
		);
		expect(now.map((h) => h.impaired)).toEqual([true]);
	});

	it('wakes a first-night character the night after, to receive what it learned', () => {
		const recorded = base
			.do((at) => ({
				type: 'RecordNightInfo',
				seatId: at.seat('cardcounter'),
				characterId: 'cardcounter',
				text: '1'
			}))
			.newDay();
		const steps: NightStep[] = [
			{ id: 'dusk', kind: 'marker', afterDawn: false, placement: 'marker', notes: [] },
			{ id: 'dawn', kind: 'marker', afterDawn: false, placement: 'marker', notes: [] }
		] as NightStep[];
		const out = withHeldInfoSteps(steps, recorded.game, recorded.characters, RULE);
		expect(out.map((s) => s.id)).toEqual(['dusk', 'cardcounter', 'dawn']);
		expect(out[1].heldInfo).toBe(true);
		expect(withHeldInfoSteps(steps, recorded.game, recorded.characters, undefined)).toEqual(steps);
	});
});
