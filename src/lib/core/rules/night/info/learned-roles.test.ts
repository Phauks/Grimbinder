/**
 * "Learn a role" rows: two players, one of them a character of a type. Each scenario
 * paraphrases the wiki pages it encodes:
 * - Private Eye: two players, one of them a named
 *   Minion;
 * - Barkeep: the same with a Townsfolk;
 * - Bookkeeper: an Outsider, or that none are in play;
 * - Loner: may register as evil and as a Minion;
 * - Peeping Tom: may register as good and as a Townsfolk;
 * - Drunk: any information may be given.
 */
import { describe, expect, it } from 'vitest';
import type { Command } from '#lib/core/engine/index.ts';
import { castGame, testCharacters as characters } from '#lib/core/model/fixtures.test-support.ts';
import { infoPicker } from './picker.ts';
import { learnedRoleKey, learnedRoles } from './learned-roles.ts';

function rolesOf(cast: string[], character: string, ...extra: ((seats: string[]) => Command)[]) {
	const { game: g, seats } = castGame(cast, ...extra);
	const picker = infoPicker(g, seats[cast.indexOf(character)], character, characters)!;
	return { roles: learnedRoles(g, picker, characters)!, seats };
}

const remind =
	(at: number, characterId: string, label: string) =>
	(s: string[]): Command => ({
		type: 'AddReminder',
		seatId: s[at],
		reminder: { characterId, label }
	});

describe('learnedRoles', () => {
	it('Private Eye: one row per Minion, its true character, true', () => {
		const { roles, seats } = rolesOf(
			['privateeye', 'railroadtycoon', 'apothecary', 'outlaw', 'cardcounter'],
			'privateeye'
		);
		expect(roles.rows).toEqual([
			{ target: seats[1], characterIds: ['railroadtycoon'], reason: 'true' },
			{ target: seats[2], characterIds: ['apothecary'], reason: 'true' }
		]);
		expect(roles.none).toBeUndefined();
		expect(roles.anyOther).toBeUndefined();
	});

	it('Private Eye: the Loner is a row of its own, shown as any Minion on the script', () => {
		const { roles, seats } = rolesOf(
			['privateeye', 'loner', 'apothecary', 'outlaw', 'cardcounter'],
			'privateeye'
		);
		expect(roles.rows[0]).toEqual({
			target: seats[2],
			characterIds: ['apothecary'],
			reason: 'true'
		});
		const loner = roles.rows[1];
		expect(loner).toMatchObject({
			target: seats[1],
			reason: 'registers',
			registered: [seats[1]]
		});
		expect(loner.characterIds).toEqual(
			expect.arrayContaining(['railroadtycoon', 'apothecary', 'peepingtom'])
		);
		expect(loner.characterIds).not.toContain('cardcounter');
	});

	it('Barkeep: the Peeping Tom may be shown as a Townsfolk', () => {
		const { roles, seats } = rolesOf(
			['barkeep', 'peepingtom', 'outlaw', 'cardcounter', 'deputy'],
			'barkeep'
		);
		const spy = roles.rows.find((r) => r.target === seats[1]);
		expect(spy).toMatchObject({ reason: 'registers', registered: [seats[1]] });
		expect(spy?.characterIds).toEqual(expect.arrayContaining(['cardcounter', 'deputy', 'barkeep']));
		expect(roles.rows.filter((r) => r.reason === 'true').map((r) => r.characterIds)).toEqual([
			['cardcounter'],
			['deputy']
		]);
	});

	it('Bookkeeper: none in play is valid with no Outsiders', () => {
		const { roles } = rolesOf(
			['bookkeeper', 'barkeep', 'outlaw', 'apothecary', 'cardcounter'],
			'bookkeeper'
		);
		expect(roles.rows).toEqual([]);
		expect(roles.none).toBe('true');
	});

	it('puts the row the setup reminders mark first, with its Wrong player', () => {
		const { roles, seats } = rolesOf(
			['privateeye', 'railroadtycoon', 'apothecary', 'outlaw', 'cardcounter'],
			'privateeye',
			remind(2, 'privateeye', 'Henchman'),
			remind(4, 'privateeye', 'Wrong')
		);
		expect(roles.rows[0]).toEqual({
			target: seats[2],
			characterIds: ['apothecary'],
			other: seats[4],
			reason: 'true',
			marked: true
		});
		expect(roles.rows).toHaveLength(2);
	});

	it('a drunk Private Eye: any marked player is allowed, shown as any Minion', () => {
		const { roles, seats } = rolesOf(
			['privateeye', 'railroadtycoon', 'outlaw', 'cardcounter', 'deputy'],
			'privateeye',
			remind(0, 'impostor', 'Is The Impostor'),
			remind(3, 'privateeye', 'Henchman')
		);
		expect(roles.anyOther).toBe('unreliable');
		expect(roles.rows[0]).toMatchObject({ target: seats[3], reason: 'unreliable', marked: true });
		expect(roles.rows[0].characterIds).toEqual(
			expect.arrayContaining(['railroadtycoon', 'apothecary'])
		);
	});

	it('a marked player who is not that type, with a sober Private Eye, is not valid', () => {
		const { roles, seats } = rolesOf(
			['privateeye', 'railroadtycoon', 'outlaw', 'cardcounter', 'deputy'],
			'privateeye',
			remind(3, 'privateeye', 'Henchman')
		);
		expect(roles.rows[0]).toMatchObject({ target: seats[3], reason: 'invalid', marked: true });
		expect(roles.rows[1]).toMatchObject({ target: seats[1], characterIds: ['railroadtycoon'] });
	});

	// Two rows with one key crashed the night step (tester report, 2026-12-20): a player who may
	// register as two types has a row for each, with the same player and the same reason.
	it('gives every row its own key when one player may register as two types', () => {
		const cast = ['telegraphoperator', 'peepingtom', 'outlaw', 'cardcounter', 'deputy'];
		const { roles, seats } = rolesOf(cast, 'telegraphoperator');
		const spy = roles.rows.filter((r) => r.target === seats[1] && r.reason === 'registers');
		expect(spy).toHaveLength(2);
		const keys = roles.rows.map((r) => learnedRoleKey({ seatId: seats[0] }, r));
		expect(new Set(keys).size).toBe(keys.length);
	});
});
