import { afterEach, describe, expect, it } from 'vitest';
import { ELECTION_GAMES } from '#lib/core/elections/rules.ts';
import { electionFileValue } from '#lib/core/modes/election-file.test-support.ts';
import { PARTY_RULES } from '#lib/core/party/registry.ts';
import { partyHref } from '#lib/features/room/party-route.ts';
import { customGames } from './custom-games.svelte.ts';
import { categoryOfGame, gameOptions, gameVersions, isScriptless } from './game-choice.ts';
import { electionGame, TABLE_GAMES, tableGame } from './table-games.ts';

describe('the games played on their own screen', () => {
	it('lists each game once, with a name and its own screen', () => {
		const ids = TABLE_GAMES.map((game) => game.id);
		expect(new Set(ids).size).toBe(ids.length);
		for (const game of TABLE_GAMES) {
			expect(game.name).not.toBe(game.id);
			expect(game.screen()).toMatch(new RegExp(`/${game.id}$`));
		}
	});

	it('lists every election game and every party game the room server plays', () => {
		for (const { id } of ELECTION_GAMES) expect(tableGame(id)?.family).toBe('election');
		for (const kind of Object.keys(PARTY_RULES)) expect(tableGame(kind)).toBeDefined();
	});

	it('sets every party game with two ways to play to own devices, as the Room does', () => {
		for (const kind of Object.keys(PARTY_RULES).filter((k) => k !== 'two-rooms'))
			expect(tableGame(kind)?.onOwnDevices, kind).toBeDefined();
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
				game.id === 'two-rooms' ? 0 : ['heads-up', 'sounds-fishy'].includes(game.id) ? 1 : 2;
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
		expect(game?.teams.map((t) => t.name)).toEqual(['Good', 'Evil']);
		// History names it by the file's own id.
		expect(tableGame('round-table')?.name).toBe('Round Table');
		expect(electionGame('round-table')?.version).toBe(2);
	});

	it('is kept apart from the games the Game designer edits', () => {
		customGames.add(electionFileValue());
		expect(customGames.elections.map((g) => g.id)).toEqual(['round-table']);
		expect(customGames.list.map((g) => g.id)).not.toContain('round-table');
		expect(customGames.all.map((g) => g.id)).toContain('round-table');
	});

	it('can’t take the id of a game the app brings', () => {
		for (const id of ['avalon', 'werewolf', 'two-rooms'])
			expect(customGames.add(electionFileValue(id)).ok).toBe(false);
		expect(customGames.all).toEqual([]);
	});

	it('takes a phone to its screen by the file the room sent, with no copy in its Library', () => {
		expect(partyHref({ kind: 'round-table' }, '123456')).toBeUndefined();
		const file = electionGame('avalon');
		expect(partyHref({ kind: 'round-table', file }, '123456')).toMatch(
			/\/elections\/round-table#\d{6}$/
		);
	});
});
