/**
 * The night read aloud when the app runs the game (Host: The app, Trevor 2026-12-17), on
 * Classic Werewolf: Andrew Plotkin's rules (https://www.eblong.com/zarf/werewolf.html).
 */
import { describe, expect, it } from 'vitest';
import { loadScript, SCRIPT_COLLECTIONS, toScript } from '#lib/core/data/index.ts';
import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
import { boardNightSteps } from '#lib/core/rules/night/board-steps.ts';
import { committedGameData } from '#lib/core/testing/committed-data.ts';
import { scenario } from '#lib/core/testing/scenario.ts';
import { ACT_SECONDS, narrateNight } from './narration.ts';

function werewolfGame() {
	const collection = SCRIPT_COLLECTIONS.find((c) => c.id === 'werewolf');
	const json = collection && 'scripts' in collection ? collection.scripts[0].json : [];
	const loaded = loadScript(json, committedGameData());
	if (!loaded.script) throw new Error('Classic Werewolf did not load');
	const script = toScript(loaded.script);
	return scenario(['werewolf', 'werewolf', 'seer', 'villager', 'villager', 'villager'], {
		script
	});
}

describe('the night read aloud', () => {
	it('Werewolf is a game the app can run on its own; Blood on the Clocktower is not', () => {
		const s = werewolfGame();
		expect(rulesetOf(s.game.script).night.narrated).toBe(true);
		expect(rulesetOf(undefined).night.narrated).toBeUndefined();
	});

	it('closes every eye, wakes the Werewolves then the Seer, and opens every eye', () => {
		// Plotkin: everyone closes their eyes; the werewolves open theirs and pick a victim; then
		// the seer opens theirs and asks about one player; then everyone wakes.
		const s = werewolfGame();
		const steps = narrateNight(boardNightSteps(s.game, s.characters, 'first', committedGameData()));
		expect(steps.map((step) => step.id)).toEqual(['dusk', 'werewolf', 'seer', 'dawn']);
		expect(steps[0]).toMatchObject({
			wake: ['Night falls. Everyone, close your eyes.'],
			seconds: 0
		});
		const wolves = steps[1];
		expect(wolves.wake[0]).toBe('Werewolf, open your eyes.');
		// Then what they do, as the character's ability says it.
		expect(wolves.wake[1]).toBe(s.characters.get('werewolf')!.ability);
		expect(wolves.seconds).toBe(ACT_SECONDS);
		expect(wolves.sleep).toEqual(['Werewolf, close your eyes.']);
		expect(steps[3].wake).toEqual(['Morning comes. Everyone, open your eyes.']);
	});

	it('still calls a dead Seer, so the table can’t tell which character died', () => {
		const s = werewolfGame();
		const read = ({ game, characters }: typeof s) =>
			narrateNight(boardNightSteps(game, characters, 'other', committedGameData()));
		const before = read(s);
		expect(read(s.dies('seer'))).toEqual(before);
		expect(before.map((step) => step.name)).toContain('Seer');
	});
});
