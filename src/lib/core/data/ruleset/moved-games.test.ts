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
import type { CharacterId } from '#lib/core/data/types.ts';
import { committedGameData } from '#lib/core/testing/committed-data.ts';
import { addTestGames, WEREWOLF } from '#lib/core/testing/games/index.ts';
import { gameCharacterEntries, gameCharacters, knownGame } from '#lib/core/data/game-characters.ts';
import { scriptGame } from '#lib/core/data/script-game.ts';
import { builtScriptJson } from '#lib/core/rules/setup/script-builder.ts';
import { isBundledGame, rulesetById, rulesetOf } from './index.ts';
import { missingGame, setLibraryGames } from './moved-games.ts';

afterEach(() => setLibraryGames(() => []));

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

describe('a game the Library has', () => {
	const data = committedGameData();
	const details = { name: 'New moon', author: '', game: WEREWOLF.id };
	const seer = 'seer' as CharacterId;
	const build = (entry = gameCharacterEntries(WEREWOLF.id).get(seer)!) =>
		builtScriptJson([seer], details, data, { [seer]: entry });

	it('can be built for as the app’s own can, under either id', () => {
		addTestGames();
		expect([knownGame('werewolf'), knownGame(WEREWOLF.id)]).toEqual([WEREWOLF.id, WEREWOLF.id]);
		expect(isBundledGame(WEREWOLF.id)).toBe(false);
		const names = gameCharacters(WEREWOLF.id, data).map((c) => c.name);
		expect(names).toContain('Seer');
		expect(gameCharacters('werewolf', data).every((c) => c.game === WEREWOLF.id)).toBe(true);
	});

	it('goes whole into a script built for it, so the script plays without the Library', () => {
		addTestGames();
		const json = build();
		expect(scriptGame(json)).toBe(WEREWOLF.id);
		setLibraryGames(() => []);
		const { script: loaded, problems } = loadScript(json, data);
		expect(problems).toEqual([]);
		expect(rulesetOf(loaded)).toEqual(WEREWOLF);
		expect(loaded?.characters[0].game).toBe(WEREWOLF.id);
	});

	it('tells its own characters from one that was changed', () => {
		addTestGames();
		const own = loadScript(build(), data).script!.characters[0];
		const changed = { ...gameCharacterEntries(WEREWOLF.id).get(seer)!, ability: 'Sleep well.' };
		const custom = loadScript(build(changed), data).script!.characters[0];
		expect([own.game, custom.game]).toEqual([WEREWOLF.id, undefined]);
	});

	it('gives a script from before its characters’ pictures', () => {
		addTestGames();
		const { image, ...entry } = gameCharacterEntries(WEREWOLF.id).get(seer)!;
		const old = [{ id: '_meta', name: 'Old hunt', ruleset: 'werewolf' }, entry];
		const [character] = loadScript(old, data).script!.characters;
		expect([character.game, character.image]).toEqual([WEREWOLF.id, image]);
	});
});
