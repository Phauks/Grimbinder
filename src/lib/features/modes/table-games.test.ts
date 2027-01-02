import { afterEach, describe, expect, it } from 'vitest';
import {
	askRules,
	electionRules,
	goldRules,
	nightRules,
	placeRules,
	quickRules,
	roomsRules,
	wordRules
} from '#lib/core/testing/games/game-files.test-support.ts';
import { askFileValue } from '#lib/core/modes/ask-file.test-support.ts';
import { electionFileValue } from '#lib/core/modes/election-file.test-support.ts';
import { nightFileValue } from '#lib/core/modes/night-file.test-support.ts';
import { bluffFileValue } from '#lib/core/modes/bluff-file.test-support.ts';
import { quickFileValue } from '#lib/core/modes/quick-file.test-support.ts';
import { placeFileValue } from '#lib/core/modes/place-file.test-support.ts';
import { roomsFileValue } from '#lib/core/modes/rooms-file.test-support.ts';
import { wordFileValue } from '#lib/core/modes/word-file.test-support.ts';
import { tableFileRules } from '#lib/core/modes/index.ts';
import { rulesOfParty } from '#lib/core/party/registry.ts';
import { partyHref } from '#lib/features/room/party-route.ts';
import { customGames } from './custom-games.svelte.ts';
import { knownGameName } from './game-names.ts';
import { categoriesOf, gameOptions, gameVersions, isScriptless } from './game-choice.ts';
import {
	askGame,
	electionGame,
	nightGame,
	bluffGame,
	placeGame,
	quickGame,
	roomsGame,
	tableGame,
	wordGame
} from './table-games.ts';

describe('a game the app once brought', () => {
	const FILES = import.meta.glob<{ id: string; name: string }>(
		'/src/lib/core/testing/games/*.game.json',
		{ eager: true, import: 'default' }
	);
	/** Each table game's old id, by its file's name. */
	const MOVED = {
		'crooked-council': 'crooked-council',
		'dry-county': 'dry-county',
		imposter: 'imposter',
		'crossed-wires': 'crossed-wires',
		'fools-gold': 'fools-gold',
		'one-night': 'before-sunup',
		'cheese-thief': 'pie-thief',
		insider: 'leading-question',
		werewords: 'moonword',
		spyfall: 'out-of-place',
		'heads-up': 'under-your-hat',
		'fake-artist': 'sketchy-character',
		'two-rooms': 'two-cabins'
	};

	it.each(Object.entries(MOVED))('%s is the Library’s copy once it has it', (old, file) => {
		const game = FILES[`/src/lib/core/testing/games/${file}.game.json`];
		expect(tableGame(old)).toBeUndefined();
		// Its name is known all the same, for History and a room's vote.
		expect(knownGameName(old)).toBe(game.name);
		expect(customGames.add(game).ok).toBe(true);
		expect(tableGame(old)).toMatchObject({ id: game.id, name: game.name });
		// As many players as the room server lets it start with.
		const rules = rulesOfParty({ file: tableFileRules(customGames.tables[0]) })!;
		expect(tableGame(old)!.players).toMatchObject({ min: rules.minPlayers, max: rules.maxPlayers });
		customGames.remove(game.id);
	});
});

describe('a game of elections someone made', () => {
	afterEach(() => customGames.remove('round-table'));

	it('is in New game under its own name and version, and opens on its own screen', () => {
		expect(customGames.add({ ...electionFileValue(), categories: ['Courts'] }).ok).toBe(true);
		const value = 'own:round-table';
		expect(gameOptions()).toContainEqual({ value, label: 'Round Table (Custom)' });
		expect(categoriesOf(value)).toEqual(['Courts']);
		expect(gameVersions(value).map((v) => v.value)).toEqual(['2']);
		expect(isScriptless(value)).toBe(true);
		const game = tableGame(value);
		expect(game?.screen()).toMatch(/\/elections\/round-table$/);
		expect(game?.teams.map((t) => t.name)).toEqual(['Bootleggers', 'Informants']);
		// History names it by the file's own id.
		expect(tableGame('round-table')?.name).toBe('Round Table');
		expect(electionGame('round-table')?.version).toBe(2);
	});

	it('is kept apart from the games the Game designer edits', () => {
		customGames.add(electionFileValue());
		expect(customGames.tables.map((g) => g.id)).toEqual(['round-table']);
		expect(customGames.list.map((g) => g.id)).not.toContain('round-table');
		expect(customGames.all.map((g) => g.id)).toContain('round-table');
	});

	it('can’t take the id of a game the app brings', () => {
		expect(customGames.add(electionFileValue('werewolf')).ok).toBe(false);
		expect(customGames.all).toEqual([]);
	});

	it('takes a phone to its screen by the file the room sent, with no copy in its Library', async () => {
		const file = electionRules('dry-county');
		expect(await partyHref({ kind: 'round-table', file }, '123456')).toMatch(
			/\/elections\/round-table#\d{6}$/
		);
	});
});

describe('a one night game someone made', () => {
	afterEach(() => customGames.remove('long-night'));

	it.each(['cards', 'dice'] as const)('of %s is in New game and has its own screen', (played) => {
		expect(customGames.add(nightFileValue(played)).ok).toBe(true);
		const value = 'own:long-night';
		expect(gameOptions()).toContainEqual({ value, label: 'Long Night (Custom)' });
		expect(isScriptless(value)).toBe(true);
		expect(tableGame(value)).toMatchObject({ deaths: played === 'cards' });
		expect(tableGame(value)?.screen()).toMatch(/\/one-night\/long-night$/);
		expect(nightGame('long-night')?.version).toBe(2);
		expect(electionGame('long-night')).toBeUndefined();
		// The Game designer's own games are the ones on the board.
		expect(customGames.list.map((g) => g.id)).not.toContain('long-night');
	});

	it('takes a phone to its screen by the file the room sent', async () => {
		const file = { ...nightRules('before-sunup'), id: 'long-night' };
		expect(await partyHref({ kind: 'long-night', file }, '123456')).toMatch(
			/\/one-night\/long-night#\d{6}$/
		);
	});
});

describe('a secret word game someone made', () => {
	afterEach(() => customGames.remove('odd-one'));

	it('is in New game and has its own screen', () => {
		expect(customGames.add(wordFileValue('crossed-wires')).ok).toBe(true);
		const value = 'own:odd-one';
		expect(gameOptions()).toContainEqual({ value, label: 'Odd One (Custom)' });
		expect(isScriptless(value)).toBe(true);
		// Votes go on until a side has won, so players go out.
		expect(tableGame(value)).toMatchObject({ deaths: true, rounds: true });
		expect(tableGame(value)?.screen()).toMatch(/\/word-games\/odd-one$/);
		expect(wordGame('odd-one')?.version).toBe(2);
		expect(nightGame('odd-one')).toBeUndefined();
	});

	it('takes a phone to its screen by the file the room sent', async () => {
		const file = { ...wordRules('imposter'), id: 'odd-one' };
		expect(await partyHref({ kind: 'odd-one', file }, '123456')).toMatch(
			/\/word-games\/odd-one#\d{6}$/
		);
	});
});

describe('a secret word game of questions someone made', () => {
	afterEach(() => customGames.remove('who-knew'));

	it('is in New game and has its own screen', () => {
		expect(customGames.add(askFileValue()).ok).toBe(true);
		const value = 'own:who-knew';
		expect(gameOptions()).toContainEqual({ value, label: 'Who Knew (Custom)' });
		expect(isScriptless(value)).toBe(true);
		// With no one to look for once the word is missed, everyone loses.
		expect(tableGame(value)).toMatchObject({ nobody: true });
		customGames.add(askFileValue('moonword'));
		expect(tableGame(value)?.nobody).toBe(false);
		expect(tableGame(value)?.screen()).toMatch(/\/question-games\/who-knew$/);
		expect(askGame('who-knew')?.version).toBe(2);
		expect(wordGame('who-knew')).toBeUndefined();
	});

	it('takes a phone to its screen by the file the room sent', async () => {
		const file = { ...askRules('leading-question'), id: 'who-knew' };
		expect(await partyHref({ kind: 'who-knew', file }, '123456')).toMatch(
			/\/question-games\/who-knew#\d{6}$/
		);
	});
});

describe('a secret word game of places someone made', () => {
	afterEach(() => customGames.remove('where-are-we'));

	it('is in New game and has its own screen', () => {
		expect(customGames.add(placeFileValue()).ok).toBe(true);
		const value = 'own:where-are-we';
		expect(gameOptions()).toContainEqual({ value, label: 'Where Are We (Custom)' });
		expect(isScriptless(value)).toBe(true);
		expect(tableGame(value)?.screen()).toMatch(/\/place-games\/where-are-we$/);
		expect(placeGame('where-are-we')?.version).toBe(2);
		expect(askGame('where-are-we')).toBeUndefined();
	});

	it('takes a phone to its screen by the file the room sent', async () => {
		const file = { ...placeRules(), id: 'where-are-we' };
		expect(await partyHref({ kind: 'where-are-we', file }, '123456')).toMatch(
			/\/place-games\/where-are-we#\d{6}$/
		);
	});
});

describe('a game someone made that everyone plays for themselves', () => {
	afterEach(() => {
		customGames.remove('tall-tales');
		customGames.remove('quick-quick');
	});

	it('is in New game and has its own screen', () => {
		expect(customGames.add(bluffFileValue()).ok).toBe(true);
		expect(customGames.add(quickFileValue()).ok).toBe(true);
		expect(gameOptions()).toContainEqual({ value: 'own:tall-tales', label: 'Tall Tales (Custom)' });
		expect(tableGame('own:tall-tales')).toMatchObject({
			teams: [{ id: 'players' }]
		});
		expect(tableGame('own:tall-tales')?.screen()).toMatch(/\/bluff-games\/tall-tales$/);
		expect(tableGame('own:quick-quick')?.screen()).toMatch(/\/quick-games\/quick-quick$/);
		expect(bluffGame('tall-tales')?.version).toBe(2);
		expect(quickGame('quick-quick')?.version).toBe(2);
		expect(quickGame('tall-tales')).toBeUndefined();
	});

	it('takes a phone to its screen by the file the room sent', async () => {
		const answers = { ...goldRules(), id: 'tall-tales' };
		expect(await partyHref({ kind: 'tall-tales', file: answers }, '123456')).toMatch(
			/\/bluff-games\/tall-tales#\d{6}$/
		);
		const words = { ...quickRules(), id: 'quick-quick' };
		expect(await partyHref({ kind: 'quick-quick', file: words }, '123456')).toMatch(
			/\/quick-games\/quick-quick#\d{6}$/
		);
	});
});

describe('a game of two rooms someone made', () => {
	afterEach(() => customGames.remove('upstairs-downstairs'));

	it('is in New game and has its own screen', () => {
		expect(customGames.add(roomsFileValue()).ok).toBe(true);
		const value = 'own:upstairs-downstairs';
		expect(gameOptions()).toContainEqual({ value, label: 'Upstairs, Downstairs (Custom)' });
		expect(isScriptless(value)).toBe(true);
		expect(tableGame(value)).toMatchObject({ teams: [] });
		expect(tableGame(value)?.screen()).toMatch(/\/two-rooms\/upstairs-downstairs$/);
		expect(roomsGame('upstairs-downstairs')?.version).toBe(2);
		expect(nightGame('upstairs-downstairs')).toBeUndefined();
	});

	it('takes a phone to its screen by the file the room sent', async () => {
		const file = { ...roomsRules(), id: 'upstairs-downstairs' };
		expect(await partyHref({ kind: 'upstairs-downstairs', file }, '123456')).toMatch(
			/\/two-rooms\/upstairs-downstairs#\d{6}$/
		);
	});
});
