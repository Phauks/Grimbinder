import { describe, expect, it } from 'vitest';
import { castGame, newGame, testCharacters } from '#lib/core/model/fixtures.test-support.ts';
import {
	playerCounts,
	playersLine,
	ruleCharactersLine,
	standardPlayerCounts
} from './players-line.ts';
import { WEREWOLF } from '#lib/core/testing/games/index.ts';

describe('Game info’s players', () => {
	it('gives the standard split for the table before characters are assigned', () => {
		const { session } = newGame(8);
		expect(playersLine(playerCounts(session.game, testCharacters))).toBe(
			'8 (5 Citizens, 1 Outcast, 1 Henchman, 1 Beast)'
		);
	});

	it('counts the characters in play once assigned, so setup changes show', () => {
		// The Railroad Tycoon adds two Outcasts.
		const { session } = castGame([
			'barkeep',
			'cardcounter',
			'pianoplayer',
			'hiredhand',
			'impostor',
			'folkhero',
			'railroadtycoon',
			'outlaw'
		]);
		expect(playersLine(playerCounts(session.game, testCharacters))).toBe(
			'8 (3 Citizens, 3 Outcasts, 1 Henchman, 1 Beast)'
		);
	});

	it('counts a Drunk as the Outcast they are, whatever their token shows', () => {
		// Drunk
		const { session } = castGame(
			['barkeep', 'cardcounter', 'pianoplayer', 'apothecary', 'outlaw'],
			(seats) => ({
				type: 'AddReminder',
				seatId: seats[0],
				reminder: { characterId: 'impostor', label: 'Is The Impostor' }
			})
		);
		expect(playersLine(playerCounts(session.game, testCharacters))).toBe(
			'5 (2 Citizens, 1 Outcast, 1 Henchman, 1 Beast)'
		);
	});

	it('adds Travellers only when there are any; Fabled get a line of their own', () => {
		const { session } = castGame(
			['barkeep', 'cardcounter', 'pianoplayer', 'deputy', 'apothecary', 'outlaw', 'quickdraw'],
			{ type: 'AddRuleCharacter', characterId: 'houseexceptions' }
		);
		expect(playersLine(playerCounts(session.game, testCharacters))).toBe(
			'7 (4 Citizens, 0 Outcasts, 1 Henchman, 1 Beast, 1 Stranger)'
		);
		// No player is a Fabled (Trevor, 2026-10-20).
		expect(ruleCharactersLine(session.game, testCharacters)).toBe('1 Omen');
		expect(ruleCharactersLine(newGame(8).session.game, testCharacters)).toBe('');
	});

	it('splits a game with no Travellers by its own types, every seat dealt', () => {
		// No player joins beyond Werewolf's table, so 16 seats are all dealt.
		const line = playersLine(standardPlayerCounts(16, undefined, WEREWOLF));
		expect(line).toMatch(/^16 \(/);
		expect(line).not.toMatch(/Traveller|Citizens|Beast/);
	});

	it('gives each type its count, name and colour, for a box each', () => {
		expect(standardPlayerCounts(8).types).toEqual([
			{ type: 'townsfolk', count: '5', name: 'Citizens', tone: 'good' },
			{ type: 'outsider', count: '1', name: 'Outcast', tone: 'good' },
			{ type: 'minion', count: '1', name: 'Henchman', tone: 'evil' },
			{ type: 'demon', count: '1', name: 'Beast', tone: 'evil' }
		]);
	});
});
