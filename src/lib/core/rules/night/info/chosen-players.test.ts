/**
 * "Learn players" rows, marked by the character's reminders first. Each scenario
 * paraphrases the wiki pages it encodes:
 * - Old Friend: the player learns one good player;
 * - Hotelier: three players, exactly one of them evil;
 * - Loner: may register as evil;
 * - Drunk: any information may be given.
 */
import { describe, expect, it } from 'vitest';
import type { Command } from '#lib/core/engine/index.ts';
import {
	newGame,
	run,
	testCharacters as characters
} from '#lib/core/model/fixtures.test-support.ts';
import { infoPicker } from './picker.ts';
import { chosenPlayers } from './chosen-players.ts';

const names = ['Ana', 'Ben', 'Cat', 'Dev', 'Eve', 'Fay'];

function rowsOf(cast: string[], character: string, ...extra: ((seats: string[]) => Command)[]) {
	const { session, ctx, seats } = newGame(names.slice(0, cast.length));
	const s = run(
		session,
		ctx,
		...cast.map((characterId, i): Command => ({
			type: 'AssignCharacter',
			seatId: seats[i],
			characterId
		})),
		...extra.map((f) => f(seats))
	);
	const picker = infoPicker(s.game, seats[cast.indexOf(character)], character, characters)!;
	return { players: chosenPlayers(s.game, picker)!, seats };
}

const know =
	(at: number, characterId: string) =>
	(s: string[]): Command => ({
		type: 'AddReminder',
		seatId: s[at],
		reminder: { characterId, label: 'Know' }
	});

describe('chosenPlayers', () => {
	it('Old Friend: one row per good player, true', () => {
		const { players, seats } = rowsOf(
			['oldfriend', 'outlaw', 'cardcounter', 'deputy'],
			'oldfriend'
		);
		expect(players.rows).toEqual([
			{ target: seats[2], seats: [], reason: 'true' },
			{ target: seats[3], seats: [], reason: 'true' }
		]);
		expect(players.anyOther).toBeUndefined();
	});

	it('Old Friend: the player with Know comes first, marked', () => {
		const { players, seats } = rowsOf(
			['oldfriend', 'outlaw', 'cardcounter', 'deputy'],
			'oldfriend',
			know(3, 'oldfriend')
		);
		expect(players.rows).toEqual([
			{ target: seats[3], seats: [], reason: 'true', marked: true, exact: true },
			{ target: seats[2], seats: [], reason: 'true' }
		]);
	});

	it('Old Friend: Know on an evil player is not valid, still first', () => {
		const { players, seats } = rowsOf(
			['oldfriend', 'outlaw', 'cardcounter', 'deputy'],
			'oldfriend',
			know(1, 'oldfriend')
		);
		expect(players.rows[0]).toMatchObject({ target: seats[1], reason: 'invalid', marked: true });
		expect(players.rows).toHaveLength(3);
	});

	it('Old Friend: a Loner with Know is good, so true', () => {
		const { players, seats } = rowsOf(
			['oldfriend', 'outlaw', 'loner', 'deputy'],
			'oldfriend',
			know(2, 'oldfriend')
		);
		expect(players.rows[0]).toMatchObject({ target: seats[2], reason: 'true', marked: true });
	});

	it('Hotelier: rows grouped by the evil player, with who may be shown beside them', () => {
		const { players, seats } = rowsOf(
			['hotelier', 'outlaw', 'cardcounter', 'deputy', 'apothecary'],
			'hotelier'
		);
		expect(players.rows).toEqual([
			{ target: seats[1], seats: [seats[2], seats[3]], reason: 'true' },
			{ target: seats[4], seats: [seats[2], seats[3]], reason: 'true' }
		]);
	});

	it('Hotelier: the three marked players come first, as one exact row', () => {
		const { players, seats } = rowsOf(
			['hotelier', 'cardcounter', 'deputy', 'outlaw', 'apothecary'],
			'hotelier',
			know(1, 'hotelier'),
			know(2, 'hotelier'),
			know(4, 'hotelier')
		);
		expect(players.rows[0]).toEqual({
			target: seats[4],
			seats: [seats[1], seats[2]],
			reason: 'true',
			marked: true,
			exact: true
		});
		expect(players.rows).toHaveLength(3);
	});

	it('Hotelier: three marked players with two evil are not valid', () => {
		const { players } = rowsOf(
			['hotelier', 'cardcounter', 'deputy', 'outlaw', 'apothecary'],
			'hotelier',
			know(1, 'hotelier'),
			know(3, 'hotelier'),
			know(4, 'hotelier')
		);
		expect(players.rows[0]).toMatchObject({ reason: 'invalid', marked: true, exact: true });
	});

	it('Hotelier: with one Know placed so far, rows holding that player come first', () => {
		const { players, seats } = rowsOf(
			['hotelier', 'cardcounter', 'deputy', 'outlaw', 'apothecary'],
			'hotelier',
			know(4, 'hotelier')
		);
		expect(players.rows[0]).toMatchObject({ target: seats[4], marked: true });
		expect(players.rows[0].exact).toBeUndefined();
		expect(players.rows[1].marked).toBeUndefined();
	});

	it('Hotelier: a Loner may be the evil one, by registration', () => {
		const { players, seats } = rowsOf(
			['hotelier', 'loner', 'cardcounter', 'deputy', 'outlaw'],
			'hotelier'
		);
		expect(players.rows.find((r) => r.target === seats[1])).toMatchObject({
			reason: 'registers',
			registered: [seats[1]]
		});
	});

	it('a drunk Old Friend: any player is allowed, the marked one still first', () => {
		const { players, seats } = rowsOf(
			['oldfriend', 'outlaw', 'cardcounter', 'deputy'],
			'oldfriend',
			(s) => ({
				type: 'AddReminder',
				seatId: s[0],
				reminder: { characterId: 'impostor', label: 'Is The Impostor' }
			}),
			know(1, 'oldfriend')
		);
		expect(players.anyOther).toBe('unreliable');
		expect(players.rows[0]).toMatchObject({ target: seats[1], reason: 'unreliable', marked: true });
	});
});
