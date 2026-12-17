/**
 * Classic Mafia, the app's own script in the Mafia collection, played on the engine: Dmitry
 * Davidoff's game as https://en.wikipedia.org/wiki/Mafia_(party_game) describes it, paraphrased
 * in each test. The Detective and Doctor are the investigative and protective roles the article
 * lists as common in modern games.
 */
import { describe, expect, it } from 'vitest';
import { loadScript, SCRIPT_COLLECTIONS, toScript } from '#lib/core/data/index.ts';
import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
import { setupCounts } from '#lib/core/data/ruleset/ports.ts';
import { blockThreshold } from '#lib/core/rules/day/voting.ts';
import { gameEnds } from '#lib/core/rules/game-end/game-end.ts';
import { boardNightSteps } from '#lib/core/rules/night/board-steps.ts';
import { analyseSetup } from '#lib/core/rules/setup/setup.ts';
import { committedGameData } from '#lib/core/testing/committed-data.ts';
import { scenario } from '#lib/core/testing/scenario.ts';
import { MAFIA } from './mafia.ts';

function classicMafia() {
	const collection = SCRIPT_COLLECTIONS.find((c) => c.id === 'mafia');
	const json = collection && 'scripts' in collection ? collection.scripts[0].json : [];
	const loaded = loadScript(json, committedGameData());
	if (!loaded.script) throw new Error('Classic Mafia did not load');
	return { loaded, script: toScript(loaded.script) };
}

const town = ['mafioso', 'mafioso', 'detective', 'doctor', 'villager', 'villager', 'villager'];

describe('Mafia ruleset', () => {
	it('makes a third of the players Mafiosi, rounded to the nearest whole number', () => {
		// Davidoff's rules: a third of the players, rounded to the nearest whole number.
		const mafiosi = (players: number) => setupCounts(MAFIA, players)?.demon;
		expect([6, 7, 8, 9, 10, 11, 12, 13, 14, 15].map(mafiosi)).toEqual([
			2, 2, 3, 3, 3, 4, 4, 4, 5, 5
		]);
		for (let players = 6; players <= 15; players++) {
			const counts = setupCounts(MAFIA, players) ?? {};
			expect((counts.townsfolk ?? 0) + (counts.demon ?? 0)).toBe(players);
		}
	});
});

describe('Classic Mafia', () => {
	it('loads as a Mafia script, its own characters not Blood on the Clocktower homebrew', () => {
		const { loaded, script } = classicMafia();
		expect(rulesetOf(script).id).toBe('mafia');
		expect(loaded.problems.map((p) => p.message)).toEqual([]);
	});

	it('deals two Mafiosi to seven players and Villagers for the rest', () => {
		const { script } = classicMafia();
		const s = scenario(town, { script });
		const inPlay = town.map((id) => s.characters.get(id)!);
		const analysis = analyseSetup({ ruleset: rulesetOf(script), players: 7, inPlay });
		expect(analysis.expected).toMatchObject({ townsfolk: [5], demon: [2] });
		expect(analysis.warnings).toEqual([]);
	});

	it('the Doctor protects before the Mafia choose, and the Detective asks after', () => {
		// The Mafia open their eyes, see each other and silently pick a victim; the Doctor's
		// choice survives any night attack, and the Detective learns whether a player is Mafia.
		const { script } = classicMafia();
		const s = scenario(town, { script });
		for (const night of ['first', 'other'] as const) {
			const ids = boardNightSteps(s.game, s.characters, night, committedGameData()).map(
				(step) => step.id
			);
			expect(ids).toEqual(['dusk', 'doctor', 'mafioso', 'detective', 'dawn']);
		}
	});

	it('an elimination needs more than half of the living', () => {
		// If over half of the players vote to eliminate the accused, they are eliminated.
		const { script } = classicMafia();
		const s = scenario(town, { script });
		expect(blockThreshold(s.game, s.characters).needed).toBe(4);
		expect(blockThreshold(s.dies(4).dies(5).game, s.characters).needed).toBe(3);
	});

	it('the Villagers win once every Mafioso is dead', () => {
		const { script } = classicMafia();
		const one = scenario(town, { script }).dies(0);
		expect(gameEnds(one.game, one.characters).map((e) => e.winner)).toEqual([]);
		const both = one.dies(1);
		expect(gameEnds(both.game, both.characters).map((e) => e.winner)).toContain('good');
	});

	it('the Mafia win once they are as many as the Villagers', () => {
		// Under the original rules, as many mafiosi as innocents is a mafia win.
		const { script } = classicMafia();
		const s = scenario(town, { script }).dies(4).dies(5);
		expect(gameEnds(s.game, s.characters)).toEqual([]);
		const even = s.dies(6);
		expect(gameEnds(even.game, even.characters).map((e) => e.rule)).toEqual(['matches-others']);
	});
});
