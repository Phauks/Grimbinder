/**
 * When the day's Execution needs its sheet (Trevor, 2026-11-06, option B): only when executing
 * the player has a choice to make, such as a save or a player executed instead
 * (Riverboat Captain, /Fall Guy). Otherwise the board's Confirm is
 * enough.
 */
import { describe, expect, it } from 'vitest';
import type { CharacterId, Script } from '#lib/core/data/index.ts';
import { scenario } from '#lib/core/testing/scenario.ts';
import { executionAsks } from './execution-asks.ts';

const scriptOf = (ids: CharacterId[]): Script => ({
	meta: { name: 'Asks' },
	entries: ids.map((id) => ({ kind: 'official' as const, id }))
});

describe('executionAsks', () => {
	it('asks nothing more on a script with no save or execution ability', () => {
		const cast: CharacterId[] = ['cardcounter', 'pianoplayer', 'deputy', 'apothecary', 'outlaw'];
		const s = scenario(cast, { script: scriptOf(cast) });
		expect(executionAsks(s.game, s.seat('cardcounter'), s.characters)).toBe(false);
	});

	it('asks Saved by while a Riverboat Captain is in play, not while it is only on the script', () => {
		const cast: CharacterId[] = ['cardcounter', 'pianoplayer', 'deputy', 'apothecary', 'outlaw'];
		const onScript = scenario(cast, { script: scriptOf([...cast, 'riverboatcaptain']) });
		expect(executionAsks(onScript.game, onScript.seat('cardcounter'), onScript.characters)).toBe(
			false
		);
		const withSailor: CharacterId[] = [
			'riverboatcaptain',
			'pianoplayer',
			'deputy',
			'apothecary',
			'outlaw'
		];
		const inPlay = scenario(withSailor, { script: scriptOf(withSailor) });
		expect(executionAsks(inPlay.game, inPlay.seat('pianoplayer'), inPlay.characters)).toBe(true);
	});

	it('asks while a Fall Guy might be executed instead', () => {
		const cast: CharacterId[] = ['cardcounter', 'pianoplayer', 'fallguy', 'apothecary', 'outlaw'];
		const s = scenario(cast, { script: scriptOf(cast) });
		expect(executionAsks(s.game, s.seat('cardcounter'), s.characters)).toBe(true);
	});

	it("asks when the Storyteller's override says the player can't die", () => {
		const cast: CharacterId[] = ['cardcounter', 'pianoplayer', 'deputy', 'apothecary', 'outlaw'];
		const s = scenario(cast, { script: scriptOf(cast) }).do((base) => ({
			type: 'SetOverride',
			seatId: base.seat('cardcounter'),
			override: { field: 'canDie', value: false }
		}));
		expect(executionAsks(s.game, s.seat('cardcounter'), s.characters)).toBe(true);
	});
});
