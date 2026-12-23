/**
 * Games that left the app for the Workshop (Trevor, 2026-12-23: "All games are workshop items"):
 * a script or saved game that names one plays the Library's, or says which is missing.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { characterIcon } from '#lib/core/data/icons.ts';
import { loadScript } from '#lib/core/data/script.ts';
import {
	readSavedGame,
	SavedGameError,
	summariseSavedGame,
	toSavedGame
} from '#lib/core/engine/persistence.ts';
import { newGame } from '#lib/core/model/fixtures.test-support.ts';
import { committedGameData } from '#lib/core/testing/committed-data.ts';
import { addTestGames, WEREWOLF } from '#lib/core/testing/games/index.ts';
import { rulesetById, rulesetOf } from './index.ts';
import { missingGame, setAddedGames } from './moved-games.ts';

afterEach(() => setAddedGames(() => undefined));

const wolf = { id: 'fang', name: 'Fang', team: 'werewolf', ability: 'Each night, bite.' };
const script = [{ id: '_meta', name: 'Old hunt', ruleset: 'werewolf' }, wolf];
const load = () => loadScript(script, committedGameData());

/** A game saved while the app still brought Werewolf. */
function savedBefore() {
	const saved = structuredClone(toSavedGame(newGame(6).session, 5000));
	for (const event of saved.log.entries[0].events)
		if (event.type === 'GameCreated')
			event.script = { ...event.script, meta: { name: 'Classic', ruleset: 'werewolf' } };
	return saved;
}

describe('a game the app no longer brings', () => {
	it('is named by a script that can’t load without it, and nothing plays in its place', () => {
		expect(missingGame({ ruleset: 'werewolf' })).toBe('Werewolf');
		const { script: loaded, problems, ok } = load();
		expect([loaded, ok, problems.length]).toEqual([undefined, false, 1]);
		expect(problems[0].message).toContain('Add Werewolf to your Library from the Workshop');
	});

	it('is named by a saved game that can’t open without it', () => {
		const open = () => readSavedGame(savedBefore());
		expect(open).toThrow(SavedGameError);
		expect(open).toThrow(expect.objectContaining({ problem: 'missing-game', game: 'Werewolf' }));
	});

	it('is the Workshop’s once the Library has it, for both', () => {
		addTestGames();
		expect(rulesetById('werewolf')).toBe(WEREWOLF);
		const loaded = load();
		expect(loaded.problems).toEqual([]);
		expect(rulesetOf(loaded.script).id).toBe(WEREWOLF.id);
		expect(summariseSavedGame(readSavedGame(savedBefore())).game).toBe(WEREWOLF.id);
	});

	it('is not missing from a script that carries it, nor any game the app plays', () => {
		expect(missingGame({ ruleset: 'werewolf', game: WEREWOLF })).toBeUndefined();
		expect(missingGame({ ruleset: 'botc' })).toBeUndefined();
		expect(missingGame({})).toBeUndefined();
	});

	it('keeps its characters’ pictures in a game saved before', () => {
		const seer = { id: 'seer', name: 'Seer', type: 'villager', ability: '', game: 'werewolf' };
		expect(characterIcon(seer as never)).toBe('werewolf/seer.svg');
	});
});
