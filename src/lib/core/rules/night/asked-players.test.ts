/**
 * Whom a night step's player is asked to choose, and the tokens their answer puts down. Each
 * case paraphrases the wiki page it encodes:
 * - Blood Brother: a player to poison on the first night, one to
 *   kill on the others;
 * - Finger Pointer: two players, the first mad about the second;
 * - Patient One: one player or no one, then three;
 * - Pretender: chooses as the Demon they think they are.
 */
import { describe, expect, it } from 'vitest';
import type { Night } from '#lib/core/model/overrides.ts';
import { scenario, type Scenario } from '#lib/core/testing/scenario.ts';
import { answerTokens, askedPlayers } from './asked-players.ts';

const asked = (s: Scenario, id: string, night: Night = 'other') =>
	askedPlayers(s.game, s.seat(id), id, night, s.characters);

describe('whom a player is asked to choose', () => {
	it('is a player for each token, by the night', () => {
		const s = scenario(['deputy', 'fingerpointer', 'bloodbrother', 'cardcounter', 'pianoplayer']);
		expect(asked(s, 'deputy')).toEqual({ tokens: ['Safe'], orNoOne: false });
		expect(asked(s, 'deputy', 'first')).toBeUndefined();
		expect(asked(s, 'fingerpointer')?.tokens).toEqual(['Bluffing', '2nd']);
		expect(asked(s, 'bloodbrother', 'first')?.tokens).toEqual(['Poisoned']);
		expect(asked(s, 'bloodbrother')?.tokens).toEqual(['Dead']);
	});

	it('is nothing for an ability that chooses no player, or already asks for its answer', () => {
		const s = scenario(['cardcounter', 'cardreader', 'rumourmonger', 'outlaw']);
		for (const id of ['cardcounter', 'cardreader', 'rumourmonger'])
			expect(asked(s, id)).toBeUndefined();
	});

	it('may be no one, until the choice is charged', () => {
		const s = scenario(['patientone', 'cardcounter', 'pianoplayer']);
		expect(asked(s, 'patientone')).toEqual({ tokens: ['Dead'], orNoOne: true });
		expect(asked(s.reminder('patientone', 'patientone', '3 Attacks'), 'patientone')).toEqual({
			tokens: ['Dead', 'Dead', 'Dead'],
			orNoOne: false
		});
	});

	it('is what the Demon they believe they are would be asked, marked with their own token', () => {
		const s = scenario(['pretender', 'twogundevil', 'cardcounter', 'pianoplayer']);
		expect(asked(s, 'pretender')?.tokens).toEqual(['Chosen', 'Chosen']);
		expect(asked(s, 'pretender', 'first')).toBeUndefined();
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
		const copies = [{ label: 'Bluffing' }, { label: '2nd' }];
		expect(answerTokens(['Bluffing', '2nd'], ['b', 'a'], copies)).toEqual([
			{ label: 'Bluffing', seatId: 'b' },
			{ label: '2nd', seatId: 'a' }
		]);
	});
});
