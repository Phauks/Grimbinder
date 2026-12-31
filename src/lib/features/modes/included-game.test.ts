import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { FIRST_GAME } from '#lib/core/data/games/first-game.ts';
import file from '#lib/core/data/games/last-orders.game.json' with { type: 'json' };
import { isCustomCharacter } from '#lib/core/data/character-type.ts';
import { gameCharacters } from '#lib/core/data/game-characters.ts';
import { libraryGame } from '#lib/core/data/ruleset/moved-games.ts';
import { playerRange } from '#lib/core/data/ruleset/ports.ts';
import { loadScript } from '#lib/core/data/index.ts';
import { testGameData } from '#lib/core/testing/game-data.ts';
import { NEW_GAME_MAX_PLAYERS } from '#lib/features/setup/selection.svelte.ts';
import { customGames } from './custom-games.svelte.ts';
import {
	FIRST_CHOICE,
	firstChoiceOf,
	gameOfChoice,
	gameOptions,
	mainScript,
	playersOfGame
} from './game-choice.ts';
import { loadIncludedGame } from './included-game.ts';
import { ownGameFile, ownGameScripts, stillHere } from './script-choices.svelte.ts';

describe('the game New game opens on, before its file has loaded', () => {
	it('is listed first, by name, with its players and its first script', () => {
		expect(ownGameFile(FIRST_CHOICE)).toBeUndefined();
		expect(gameOptions()[0]).toEqual({ value: FIRST_CHOICE, label: 'Last Orders' });
		expect(playersOfGame(FIRST_CHOICE)).toEqual(FIRST_GAME.players);
		expect(firstChoiceOf(FIRST_CHOICE)).toBe(mainScript());
		expect(gameOfChoice(mainScript())).toBe(FIRST_CHOICE);
		expect(stillHere(mainScript())).toBe(true);
	});
});

describe('the game that comes with the app', () => {
	beforeAll(async () => {
		vi.stubGlobal('fetch', async () => Response.json(file));
		await loadIncludedGame();
		vi.unstubAllGlobals();
	});
	afterEach(() => customGames.remove(FIRST_GAME.id));

	it('is what `FIRST_GAME` says it is', () => {
		const { ruleset } = libraryGame(FIRST_GAME.id)!;
		expect(file).toMatchObject({ id: FIRST_GAME.id, name: FIRST_GAME.name });
		// A public game and a game alert go by it.
		expect(ruleset.id).toBe(FIRST_GAME.id);
		expect(file.categories).toEqual(FIRST_GAME.categories);
		expect(file.scripts[0].id).toBe(FIRST_GAME.script);
		expect(playerRange(ruleset, NEW_GAME_MAX_PLAYERS)).toEqual(FIRST_GAME.players);
	});

	it('plays its scripts with no download, and is no item of the Library', () => {
		const own = ownGameFile(FIRST_CHOICE)!;
		const [first] = ownGameScripts(own);
		expect(first.value).toBe(mainScript());
		const { script } = loadScript(first.json!, testGameData());
		expect(script?.characters.length).toBe(file.scripts[0].characters.length);
		// Every device has its characters, so a shared one only names them.
		expect(first.json!.slice(1)).toEqual(file.scripts[0].characters);
		expect(customGames.all).toEqual([]);
	});

	// Trevor, 2026-12-31: "not the app, the game. Those are last order characters".
	it('has characters of its own, none of them custom until one is changed', () => {
		const own = gameCharacters(FIRST_GAME.id, testGameData());
		expect(own).toHaveLength(file.characters.length);
		expect(own.filter(isCustomCharacter)).toEqual([]);
		const [first] = file.characters;
		const written = (entry: object) =>
			loadScript([{ id: '_meta', name: 'Mine' }, entry], testGameData()).script!.characters[0];
		expect(isCustomCharacter(written(first))).toBe(false);
		expect(isCustomCharacter(written({ ...first, ability: 'Does nothing.' }))).toBe(true);
	});

	it('gives way to a copy in the Library, and is listed once', () => {
		expect(customGames.add({ ...file, version: 7 }).ok).toBe(true);
		expect(ownGameFile(FIRST_CHOICE)?.version).toBe(7);
		expect(gameOptions().filter((o) => o.label.startsWith('Last Orders'))).toHaveLength(1);
		customGames.remove(FIRST_GAME.id);
		expect(ownGameFile(FIRST_CHOICE)?.version).toBe(file.version);
	});
});
