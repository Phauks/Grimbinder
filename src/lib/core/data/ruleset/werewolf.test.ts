/**
 * Classic Werewolf, the app's own script in the Werewolf collection, played on the engine:
 * Andrew Plotkin's rules (https://www.eblong.com/zarf/werewolf.html), paraphrased in each test.
 */
import { describe, expect, it } from 'vitest';
import { loadScript, SCRIPT_COLLECTIONS, toScript } from '#lib/core/data/index.ts';
import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
import { blockThreshold } from '#lib/core/rules/day/voting.ts';
import { gameEnds } from '#lib/core/rules/game-end/game-end.ts';
import { boardNightSteps } from '#lib/core/rules/night/board-steps.ts';
import { analyseSetup } from '#lib/core/rules/setup/setup.ts';
import { committedGameData } from '#lib/core/testing/committed-data.ts';
import { scenario } from '#lib/core/testing/scenario.ts';

function classicWerewolf() {
	const collection = SCRIPT_COLLECTIONS.find((c) => c.id === 'werewolf');
	const json = collection && 'scripts' in collection ? collection.scripts[0].json : [];
	const loaded = loadScript(json, committedGameData());
	if (!loaded.script) throw new Error('Classic Werewolf did not load');
	return { loaded, script: toScript(loaded.script) };
}

const town = ['werewolf', 'werewolf', 'seer', 'villager', 'villager', 'villager', 'villager'];

describe('Classic Werewolf', () => {
	it('loads as a Werewolf script, its own characters not Blood on the Clocktower homebrew', () => {
		const { loaded, script } = classicWerewolf();
		expect(rulesetOf(script).id).toBe('werewolf');
		expect(loaded.problems.map((p) => p.message)).toEqual([]);
	});

	it('deals two Werewolves and Villagers for the rest', () => {
		// Plotkin: two Werewolf cards, one Seer, all the rest Villagers.
		const { script } = classicWerewolf();
		const s = scenario(town, { script });
		const inPlay = town.map((id) => s.characters.get(id)!);
		const analysis = analyseSetup({ ruleset: rulesetOf(script), players: 7, inPlay });
		expect(analysis.expected).toMatchObject({ townsfolk: [5], demon: [2] });
		expect(analysis.warnings).toEqual([]);
	});

	it('the Werewolves wake together each night, and the Seer asks about one player', () => {
		// Plotkin: the werewolves open their eyes and pick someone to kill; then the seer picks
		// someone to ask about.
		const { script } = classicWerewolf();
		const s = scenario(town, { script });
		for (const night of ['first', 'other'] as const) {
			const ids = boardNightSteps(s.game, s.characters, night, committedGameData()).map(
				(step) => step.id
			);
			// The Werewolves meet in their own step: no Minion info or Demon info.
			expect(ids).toEqual(['dusk', 'werewolf', 'seer', 'dawn']);
		}
	});

	it('a lynch needs more than half of the living', () => {
		// Plotkin: as soon as a majority of players vote for a player to die, they die.
		const { script } = classicWerewolf();
		const s = scenario(town, { script });
		expect(blockThreshold(s.game, s.characters).needed).toBe(4);
		expect(blockThreshold(s.dies(3).game, s.characters).needed).toBe(4);
		expect(blockThreshold(s.dies(3).dies(4).game, s.characters).needed).toBe(3);
	});

	it('the Villagers win once both Werewolves are dead', () => {
		// Plotkin: the humans win if they kill both werewolves.
		const { script } = classicWerewolf();
		const s = scenario(town, { script });
		const one = s.dies(0);
		expect(gameEnds(one.game, one.characters).map((e) => e.winner)).toEqual([]);
		const both = one.dies(1);
		expect(gameEnds(both.game, both.characters).map((e) => e.winner)).toContain('good');
	});

	it('the Werewolves win once they are as many as the Villagers', () => {
		// Plotkin: the werewolves win if they kill enough villagers that the numbers are even.
		const { script } = classicWerewolf();
		const s = scenario(town, { script }).dies(2).dies(3);
		expect(gameEnds(s.game, s.characters)).toEqual([]);
		const even = s.dies(4);
		expect(gameEnds(even.game, even.characters).map((e) => e.rule)).toEqual(['matches-others']);
	});
});
