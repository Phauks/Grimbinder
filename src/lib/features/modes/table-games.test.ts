import { describe, expect, it } from 'vitest';
import { ELECTION_GAMES } from '#lib/core/elections/rules.ts';
import { PARTY_RULES } from '#lib/core/party/registry.ts';
import { categoryOfGame, gameOptions, isScriptless } from './game-choice.ts';
import { TABLE_GAMES, tableGame } from './table-games.ts';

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
