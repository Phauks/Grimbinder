import { describe, expect, it } from 'vitest';
import type { GameId } from '#lib/core/model/index.ts';
import {
	clearNextGame,
	readNextGame,
	setNextGame,
	takeNextGame,
	withoutName
} from './next-game.ts';

const carry = { from: 'old' as GameId, drop: false, names: ['Ana', undefined], at: 1 };

describe('next game carry', () => {
	it('is taken once, by the next game only', () => {
		setNextGame(carry);
		expect(readNextGame()).toEqual(carry);
		expect(takeNextGame()).toEqual(carry);
		expect(takeNextGame()).toBeUndefined();
	});

	it('leaves off the person now running the game, and keeps their seat', () => {
		const next = { ...carry, names: ['Ana', ' wildheart ', undefined] };
		expect(withoutName(next, 'Wildheart').names).toEqual(['Ana', undefined, undefined]);
		expect(withoutName(next, '').names).toEqual(next.names);
	});

	it('is gone once the sheet clears it', () => {
		setNextGame(carry);
		clearNextGame();
		expect(takeNextGame()).toBeUndefined();
	});
});
