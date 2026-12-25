import { afterEach, describe, expect, it } from 'vitest';
import { ELECTION_GAMES } from '#lib/core/elections/rules.ts';
import { askFileValue } from '#lib/core/modes/ask-file.test-support.ts';
import { electionFileValue } from '#lib/core/modes/election-file.test-support.ts';
import { nightFileValue } from '#lib/core/modes/night-file.test-support.ts';
import { bluffFileValue } from '#lib/core/modes/bluff-file.test-support.ts';
import { quickFileValue } from '#lib/core/modes/quick-file.test-support.ts';
import { placeFileValue } from '#lib/core/modes/place-file.test-support.ts';
import { roomsFileValue } from '#lib/core/modes/rooms-file.test-support.ts';
import { wordFileValue } from '#lib/core/modes/word-file.test-support.ts';
import { NIGHT_GAMES } from '#lib/core/one-night/rules.ts';
import { PARTY_RULES } from '#lib/core/party/registry.ts';
import { partyHref } from '#lib/features/room/party-route.ts';
import { customGames } from './custom-games.svelte.ts';
import { categoryOfGame, gameOptions, gameVersions, isScriptless } from './game-choice.ts';
import {
	askGame,
	electionGame,
	nightGame,
	bluffGame,
	placeGame,
	quickGame,
	roomsGame,
	TABLE_GAMES,
	tableGame,
	wordGame
} from './table-games.ts';

describe('the games played on their own screen', () => {
	it('lists each game once, with a name and its own screen', () => {
		const ids = TABLE_GAMES.map((game) => game.id);
		expect(new Set(ids).size).toBe(ids.length);
		for (const game of TABLE_GAMES) {
			expect(game.name).not.toBe(game.id);
			expect(game.screen()).toMatch(new RegExp(`/${game.id}$`));
		}
	});

	it('lists every election, one night and party game the room server plays', () => {
		for (const { id } of NIGHT_GAMES) expect(tableGame(id)?.family).toBe('one-night');
		for (const { id } of ELECTION_GAMES) expect(tableGame(id)?.family).toBe('election');
		for (const kind of Object.keys(PARTY_RULES)) expect(tableGame(kind)).toBeDefined();
	});

	it('sets every party game with two ways to play to own devices, as the Room does', () => {
		for (const kind of Object.keys(PARTY_RULES).filter((k) => k !== 'two-rooms'))
			expect(tableGame(kind)?.onOwnDevices, kind).toBeDefined();
	});

	it('takes as many players as the room server lets it start with', () => {
		for (const [kind, rules] of Object.entries(PARTY_RULES))
			expect(tableGame(kind)?.players, kind).toMatchObject({
				min: rules.minPlayers,
				max: rules.maxPlayers
			});
	});

	it('is in New game, under its family, with no script', () => {
		const offered = gameOptions().map((o) => o.value);
		for (const game of TABLE_GAMES) {
			expect(offered).toContain(game.id);
			expect(isScriptless(game.id)).toBe(true);
		}
		expect(categoryOfGame('imposter')).toBe('word games');
		expect(categoryOfGame('cheese-thief')).toBe('one-night games');
		expect(isScriptless('botc')).toBe(false);
		expect(tableGame('botc')).toBeUndefined();
	});

	it('gives History the teams of every game but Two Rooms, one where nobody has a side', () => {
		for (const game of TABLE_GAMES) {
			const teams =
				game.id === 'two-rooms' ? 0 : ['heads-up', 'fools-gold'].includes(game.id) ? 1 : 2;
			expect(Math.min(2, game.teams.length)).toBe(teams);
		}
	});
});

describe('a game of elections someone made', () => {
	afterEach(() => customGames.remove('round-table'));

	it('is in New game under its own name and version, and opens on its own screen', () => {
		expect(customGames.add({ ...electionFileValue(), categories: ['Courts'] }).ok).toBe(true);
		const value = 'own:round-table';
		expect(gameOptions()).toContainEqual({ value, label: 'Round Table (Custom)' });
		expect(categoryOfGame(value)).toBe('courts');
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
		for (const id of ['dry-county', 'werewolf', 'two-rooms'])
			expect(customGames.add(electionFileValue(id)).ok).toBe(false);
		expect(customGames.all).toEqual([]);
	});

	it('takes a phone to its screen by the file the room sent, with no copy in its Library', async () => {
		expect(await partyHref({ kind: 'round-table' }, '123456')).toBeUndefined();
		const file = electionGame('dry-county');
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
		expect(tableGame(value)).toMatchObject({ family: 'one-night', deaths: played === 'cards' });
		expect(tableGame(value)?.screen()).toMatch(/\/one-night\/long-night$/);
		expect(nightGame('long-night')?.version).toBe(2);
		expect(electionGame('long-night')).toBeUndefined();
		// The Game designer's own games are the ones on the board.
		expect(customGames.list.map((g) => g.id)).not.toContain('long-night');
	});

	it('takes a phone to its screen by the file the room sent', async () => {
		const file = { ...nightGame('one-night')!, id: 'long-night' };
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
		expect(tableGame(value)).toMatchObject({ family: 'word', deaths: true, rounds: true });
		expect(tableGame(value)?.screen()).toMatch(/\/word-games\/odd-one$/);
		expect(wordGame('odd-one')?.version).toBe(2);
		expect(nightGame('odd-one')).toBeUndefined();
	});

	it('takes a phone to its screen by the file the room sent', async () => {
		const file = { ...wordGame('imposter')!, id: 'odd-one' };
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
		expect(tableGame(value)).toMatchObject({ family: 'word', nobody: true });
		expect(tableGame('werewords')?.nobody).toBe(false);
		expect(tableGame(value)?.screen()).toMatch(/\/question-games\/who-knew$/);
		expect(askGame('who-knew')?.version).toBe(2);
		expect(wordGame('who-knew')).toBeUndefined();
	});

	it('takes a phone to its screen by the file the room sent', async () => {
		const file = { ...askGame('insider')!, id: 'who-knew' };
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
		expect(tableGame(value)?.family).toBe('word');
		expect(tableGame(value)?.screen()).toMatch(/\/place-games\/where-are-we$/);
		expect(placeGame('where-are-we')?.version).toBe(2);
		expect(askGame('where-are-we')).toBeUndefined();
	});

	it('takes a phone to its screen by the file the room sent', async () => {
		const file = { ...placeGame('spyfall')!, id: 'where-are-we' };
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
			family: 'word',
			teams: [{ id: 'players' }]
		});
		expect(tableGame('own:tall-tales')?.screen()).toMatch(/\/bluff-games\/tall-tales$/);
		expect(tableGame('own:quick-quick')?.screen()).toMatch(/\/quick-games\/quick-quick$/);
		expect(bluffGame('tall-tales')?.version).toBe(2);
		expect(quickGame('quick-quick')?.version).toBe(2);
		expect(quickGame('tall-tales')).toBeUndefined();
	});

	it('takes a phone to its screen by the file the room sent', async () => {
		const answers = { ...bluffGame('fools-gold')!, id: 'tall-tales' };
		expect(await partyHref({ kind: 'tall-tales', file: answers }, '123456')).toMatch(
			/\/bluff-games\/tall-tales#\d{6}$/
		);
		const words = { ...quickGame('heads-up')!, id: 'quick-quick' };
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
		expect(tableGame(value)).toMatchObject({ family: 'party', teams: [] });
		expect(tableGame(value)?.screen()).toMatch(/\/two-rooms\/upstairs-downstairs$/);
		expect(roomsGame('upstairs-downstairs')?.version).toBe(2);
		expect(nightGame('upstairs-downstairs')).toBeUndefined();
	});

	it('takes a phone to its screen by the file the room sent', async () => {
		const file = { ...roomsGame('two-rooms')!, id: 'upstairs-downstairs' };
		expect(await partyHref({ kind: 'upstairs-downstairs', file }, '123456')).toMatch(
			/\/two-rooms\/upstairs-downstairs#\d{6}$/
		);
	});
});
