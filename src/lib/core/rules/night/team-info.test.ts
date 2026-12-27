import { describe, expect, it } from 'vitest';
import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';
import { teamInfoSteps } from './team-info.ts';

const demonInfo = (bluffs?: number) =>
	teamInfoSteps(MAIN_GAME, bluffs).find((step) => step.id === 'demoninfo')!;

describe('how many bluffs Demon info shows (Trevor, 2026-12-23: "allow 0/1/2/3")', () => {
	const WAKE = 'Wake the Beast. Show them their Henchmen.';

	it('is the game’s own number when nothing else sets one', () => {
		expect(demonInfo().first).toBe(`${WAKE} Show them 3 good characters not in play as bluffs.`);
	});

	it.each([
		[0, ''],
		[1, ' Show them 1 good character not in play as a bluff.'],
		[2, ' Show them 2 good characters not in play as bluffs.'],
		[3, ' Show them 3 good characters not in play as bluffs.']
	])('says %i when a mode or rule sets it', (count, line) => {
		expect(demonInfo(count).first).toBe(WAKE + line);
		// Bluffs are the first night's.
		expect(demonInfo(count).other).toBe(WAKE);
	});
});
