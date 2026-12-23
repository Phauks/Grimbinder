import { describe, expect, it } from 'vitest';
import { BOTC } from '#lib/core/data/ruleset/botc.ts';
import { teamInfoSteps } from './team-info.ts';

const demonInfo = (bluffs?: number) =>
	teamInfoSteps(BOTC, bluffs).find((step) => step.id === 'demoninfo')!;

describe('how many bluffs Demon info shows (Trevor, 2026-12-23: "allow 0/1/2/3")', () => {
	const WAKE = 'Wake the Demon. Show them their Minions.';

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
