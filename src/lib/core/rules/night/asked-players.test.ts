/**
 * Whom a night step's player is asked to choose, and the tokens their answer puts down. Each
 * case paraphrases the wiki page it encodes:
 * - https://wiki.bloodontheclocktower.com/Lleech: a player to poison on the first night, one to
 *   kill on the others;
 * - https://wiki.bloodontheclocktower.com/Harpy: two players, the first mad about the second;
 * - https://wiki.bloodontheclocktower.com/Po: one player or no one, then three;
 * - https://wiki.bloodontheclocktower.com/Lunatic: chooses as the Demon they think they are.
 */
import { describe, expect, it } from 'vitest';
import type { Night } from '#lib/core/model/overrides.ts';
import { scenario, type Scenario } from '#lib/core/testing/scenario.ts';
import { answerTokens, askedPlayers } from './asked-players.ts';

const asked = (s: Scenario, id: string, night: Night = 'other') =>
	askedPlayers(s.game, s.seat(id), id, night, s.characters);

describe('whom a player is asked to choose', () => {
	it('is a player for each token, by the night', () => {
		const s = scenario(['monk', 'harpy', 'lleech', 'chef', 'empath']);
		expect(asked(s, 'monk')).toEqual({ tokens: ['Safe'], orNoOne: false });
		expect(asked(s, 'monk', 'first')).toBeUndefined();
		expect(asked(s, 'harpy')?.tokens).toEqual(['Mad', '2nd']);
		expect(asked(s, 'lleech', 'first')?.tokens).toEqual(['Poisoned']);
		expect(asked(s, 'lleech')?.tokens).toEqual(['Dead']);
	});

	it('is nothing for an ability that chooses no player, or already asks for its answer', () => {
		const s = scenario(['chef', 'fortuneteller', 'gossip', 'imp']);
		for (const id of ['chef', 'fortuneteller', 'gossip']) expect(asked(s, id)).toBeUndefined();
	});

	it('may be no one, until the choice is charged', () => {
		const s = scenario(['po', 'chef', 'empath']);
		expect(asked(s, 'po')).toEqual({ tokens: ['Dead'], orNoOne: true });
		expect(asked(s.reminder('po', 'po', '3 Attacks'), 'po')).toEqual({
			tokens: ['Dead', 'Dead', 'Dead'],
			orNoOne: false
		});
	});

	it('is what the Demon they believe they are would be asked, marked with their own token', () => {
		const s = scenario(['lunatic', 'shabaloth', 'chef', 'empath']);
		expect(asked(s, 'lunatic')?.tokens).toEqual(['Chosen', 'Chosen']);
		expect(asked(s, 'lunatic', 'first')).toBeUndefined();
	});
});

describe('the tokens an answer puts down', () => {
	const at = (seatId: string) => ({ reminderId: `on-${seatId}`, seatId });

	it('moves the only copy off last night’s player', () => {
		const copies = [{ label: 'Poisoned', at: at('a') }];
		expect(answerTokens(['Poisoned'], ['b'], copies)).toEqual([
			{ label: 'Poisoned', seatId: 'b', at: at('a') }
		]);
	});

	it('takes a copy from the bank before one on the board', () => {
		const copies = [{ label: 'Poisoned', at: at('a') }, { label: 'Poisoned' }];
		expect(answerTokens(['Poisoned'], ['b'], copies)).toEqual([{ label: 'Poisoned', seatId: 'b' }]);
	});

	it('leaves a token already on its player, and moves the other', () => {
		const copies = [
			{ label: 'Safe', at: at('b') },
			{ label: 'Safe', at: at('c') }
		];
		expect(answerTokens(['Safe', 'Safe'], ['a', 'b'], copies)).toEqual([
			{ label: 'Safe', seatId: 'a', at: at('c') }
		]);
		expect(answerTokens(['Safe', 'Safe'], ['c', 'b'], copies)).toEqual([]);
	});

	it('gives each player the token of their place in the order', () => {
		const copies = [{ label: 'Mad' }, { label: '2nd' }];
		expect(answerTokens(['Mad', '2nd'], ['b', 'a'], copies)).toEqual([
			{ label: 'Mad', seatId: 'b' },
			{ label: '2nd', seatId: 'a' }
		]);
	});
});
