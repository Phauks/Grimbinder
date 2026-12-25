/** Counting reminders that move at dawn or dusk (plan M53, `counters.ts`). */
import { describe, expect, it } from 'vitest';
import type { Script } from '#lib/core/data/types.ts';
import { parseCharacterRules } from '#lib/core/data/character-rules.ts';
import { Issues } from '#lib/core/data/validate.ts';
import { refused, warned } from '#lib/core/model/fixtures.test-support.ts';
import { GENERIC_REMINDER_ID, numberSymbol } from '#lib/core/model/index.ts';
import { scenario, type Scenario } from '#lib/core/testing/scenario.ts';
import { counterMoves } from './counters.ts';

const official = (id: string) => ({ kind: 'official' as const, id });
const script = (ids: string[]): Script => ({ entries: ids.map(official) });

/** The labels of `characterId`'s reminders, seat by seat. */
function labelsOf(s: Scenario, characterId: string): string[] {
	return s.game.seating.flatMap((id) =>
		s.game.seats[id].reminders.filter((r) => r.characterId === characterId).map((r) => r.label)
	);
}

const dawn = (s: Scenario) => s.newDay().do({ type: 'AdvanceCounters', at: 'dawn' });
const dusk = (s: Scenario) => s.dusk().do({ type: 'AdvanceCounters', at: 'dusk' });

describe('counter rules', () => {
	it('reads a run of the character own reminders, and reports the rest', () => {
		const ok = parseCharacterRules(
			{ counter: { tokens: ['Day 1', 'Day 2'], at: 'dawn', replaces: true } },
			'rules',
			new Issues(),
			['Day 1', 'Day 2']
		);
		expect(ok?.counter).toEqual({ tokens: ['Day 1', 'Day 2'], at: 'dawn', replaces: true });
		const issues = new Issues();
		parseCharacterRules({ counter: { tokens: ['Day 9'], at: 'noon', extra: 1 } }, 'rules', issues, [
			'Day 1'
		]);
		expect(issues.list).toHaveLength(3);
	});
});

describe('counterMoves', () => {
	it('swaps the Doomsday Train day token for the next at each dawn', () => {
		// Doomsday Train
		const s = scenario(['doomsdaytrain', 'cardcounter', 'pianoplayer', 'deputy', 'sheriff'], {
			script: script(['doomsdaytrain', 'cardcounter', 'pianoplayer', 'deputy', 'sheriff'])
		});
		const day1 = dawn(s);
		expect(labelsOf(day1, 'doomsdaytrain')).toEqual(['Day 1']);
		// Nothing moves for the Doomsday Train at dusk.
		expect(counterMoves(day1.dusk().game, s.characters, 'dusk')).toEqual([]);
		const day2 = dawn(day1.dusk());
		expect(labelsOf(day2, 'doomsdaytrain')).toEqual(['Day 2']);
		expect(day2.game.seats[day2.seat('doomsdaytrain')].reminders).toHaveLength(1);
		// Past day 5 there is no next token.
		let day5 = day2;
		for (let i = 0; i < 3; i++) day5 = dawn(day5.dusk());
		expect(labelsOf(day5, 'doomsdaytrain')).toEqual(['Day 5']);
		expect(counterMoves(day5.dusk().newDay().game, s.characters, 'dawn')).toEqual([]);
	});

	it('adds the Stampede next day token beside the last', () => {
		// Stampede
		const cast = ['stampede', 'cardcounter', 'pianoplayer', 'deputy', 'sheriff'];
		const s = scenario(cast, { script: script(cast) });
		const day2 = dawn(dawn(s).dusk());
		expect(labelsOf(day2, 'stampede')).toEqual(['Day 1', 'Day 2']);
		// A token the Storyteller already placed is not placed again.
		const placed = s.newDay().reminder('stampede', 'stampede', 'Day 1');
		expect(counterMoves(placed.game, s.characters, 'dawn')).toEqual([]);
	});

	it('adds the Rainmaker and Bad Batch next night token at dusk', () => {
		// Rainmaker
		// Bad Batch
		const cast = ['rainmaker', 'badbatch', 'cardcounter', 'pianoplayer', 'deputy'];
		const s = scenario(cast, { script: script(cast) });
		const night2 = dusk(s.newDay());
		expect(labelsOf(night2, 'rainmaker')).toEqual(['Night 2']);
		expect(labelsOf(night2, 'badbatch')).toEqual(['Night 2']);
		expect(counterMoves(night2.newDay().game, s.characters, 'dawn')).toEqual([]);
	});

	it('leaves the board alone when no counter is in play', () => {
		const s = scenario(['cardcounter', 'pianoplayer', 'deputy', 'outlaw', 'apothecary']).newDay();
		expect(warned(s.session, s.ctx, { type: 'AdvanceCounters', at: 'dawn' })).toEqual([
			'no-change'
		]);
	});
});

describe('number tokens that count up', () => {
	const numbered = (n: number) =>
		scenario(['cardcounter', 'pianoplayer', 'deputy', 'outlaw', 'apothecary']).do((s) => ({
			type: 'AddReminder',
			seatId: s.seat('cardcounter'),
			reminder: { characterId: GENERIC_REMINDER_ID, label: '' },
			look: { symbol: numberSymbol(n) }
		}));
	const tokenOf = (s: Scenario) => s.game.seats[s.seat('cardcounter')].reminders[0];

	it('goes up by one at the dusk or dawn the Storyteller picked', () => {
		const s = numbered(3);
		const counting = s.do({
			type: 'SetReminderCountsUp',
			reminderId: tokenOf(s).reminderId,
			countsUp: 'dusk'
		});
		expect(tokenOf(counting).countsUp).toBe('dusk');
		expect(tokenOf(dawn(counting)).symbol).toBe('#3');
		expect(tokenOf(dusk(counting)).symbol).toBe('#4');
		const stopped = counting.do({ type: 'SetReminderCountsUp', reminderId: tokenOf(s).reminderId });
		expect(tokenOf(stopped).countsUp).toBeUndefined();
		expect(tokenOf(dusk(stopped)).symbol).toBe('#3');
	});

	it('moves only the number tokens when asked to', () => {
		const cast = ['stampede', 'cardcounter', 'pianoplayer', 'deputy', 'sheriff'];
		const s = scenario(cast, { script: script(cast) }).do((at) => ({
			type: 'AddReminder',
			seatId: at.seat('cardcounter'),
			reminder: { characterId: GENERIC_REMINDER_ID, label: '' },
			look: { symbol: numberSymbol(1), countsUp: 'dawn' }
		}));
		const day = s.newDay().do({ type: 'AdvanceCounters', at: 'dawn', numbersOnly: true });
		expect(labelsOf(day, 'riot')).toEqual([]);
		expect(day.game.seats[day.seat('cardcounter')].reminders[0].symbol).toBe('#2');
	});

	it('stops at the highest number', () => {
		const s = numbered(20);
		const counting = s.do({
			type: 'SetReminderCountsUp',
			reminderId: tokenOf(s).reminderId,
			countsUp: 'dawn'
		});
		expect(counterMoves(counting.newDay().game, s.characters, 'dawn')).toEqual([]);
	});

	it('only a number token counts up', () => {
		const s = scenario(['cardcounter', 'pianoplayer', 'deputy', 'outlaw', 'apothecary']).do(
			(at) => ({
				type: 'AddReminder',
				seatId: at.seat('cardcounter'),
				reminder: { characterId: GENERIC_REMINDER_ID, label: '' },
				look: { symbol: '★' }
			})
		);
		expect(
			refused(s.session, s.ctx, {
				type: 'SetReminderCountsUp',
				reminderId: tokenOf(s).reminderId,
				countsUp: 'dawn'
			})
		).toBe('invalid-counts-up');
	});
});
