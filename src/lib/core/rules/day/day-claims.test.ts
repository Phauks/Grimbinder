/**
 * Claims players make in town, by their rules block:
 * - Tipster (guesses up to 5 players' characters)
 * - Rumour Monger (a public statement; if true, a player dies)
 * - Snake Oil Seller (two pieces of information, one true)
 * Who a day ability's use is about:
 * - Gunfighter (publicly chooses a player)
 * - Newlywed (the first player to nominate them)
 * - Circuit Judge (forces the current execution, after another
 *   player nominated)
 * - Battering Ram (the player they nominate dies unless the Demon)
 * - Mad Dog, /Shakedown Artist, /Quick Draw (the chosen dies)
 * - Bungler, /Duellist, /Trickster (choose a player)
 * - Runaway Heiress (a Minion guesses)
 */
import { testGameCharacters } from '#lib/core/testing/game-data.ts';
import { describe, expect, it } from 'vitest';
import type { Command } from '#lib/core/engine/index.ts';
import type { CharacterRules } from '#lib/core/data/character-rules.ts';
import type { CharacterLookup } from '#lib/core/model/characters.ts';
import {
	newGame,
	plainGame,
	run,
	testCharacters as characters
} from '#lib/core/model/fixtures.test-support.ts';
import {
	correctGuesses,
	dayClaim,
	dayUseDeath,
	dayUseOf,
	dayUseSuggestion,
	dayUseWho,
	guessLimit
} from './day-claims.ts';

/** A lookup holding one custom character with only a rules block. */
const lookupOf = (id: string, rules: CharacterRules) =>
	new Map([[id, { rules }]]) as unknown as CharacterLookup;

describe('dayClaim', () => {
	it('reads each character’s claim from its rules block', () => {
		expect(dayClaim(plainGame(), 'tipster', testGameCharacters())).toBe('guesses');
		expect(dayClaim(plainGame(), 'rumourmonger', testGameCharacters())).toBe('statement');
		expect(dayClaim(plainGame(), 'snakeoilseller', testGameCharacters())).toBe('statements');
		expect(dayClaim(plainGame(), 'barkeep', testGameCharacters())).toBeUndefined();
	});

	it('reads a custom character’s own block', () => {
		const custom = lookupOf('herald', { dayClaim: 'statement' });
		expect(dayClaim(plainGame(), 'herald', custom)).toBe('statement');
	});
});

describe('dayUseWho', () => {
	it('reads who marking the ability used asks for', () => {
		expect(dayUseWho(plainGame(), 'gunfighter', testGameCharacters())).toBe('chosen');
		expect(dayUseWho(plainGame(), 'newlywed', testGameCharacters())).toBe('nominator');
		expect(dayUseWho(plainGame(), 'circuitjudge', testGameCharacters())).toBe('nominee');
		// The Lawyer's question and the Riverbank Angler's advice are about no player.
		expect(dayUseWho(plainGame(), 'lawyer', testGameCharacters())).toBeUndefined();
		expect(dayUseWho(plainGame(), 'riverbankangler', testGameCharacters())).toBeUndefined();
	});

	it('reads whether the player dies, and the token that marks it used', () => {
		for (const id of ['gunfighter', 'maddog', 'shakedownartist', 'quickdraw', 'batteringram'])
			expect(dayUseOf(plainGame(), id, testGameCharacters())?.kills, id).toBe(true);
		for (const id of ['bungler', 'duellist', 'trickster', 'runawayheiress', 'newlywed'])
			expect(dayUseOf(plainGame(), id, testGameCharacters())?.kills, id).toBeUndefined();
		expect(dayUseOf(plainGame(), 'batteringram', testGameCharacters())).toEqual({
			who: 'nominated',
			kills: true,
			spentToken: 'May Not Nominate'
		});
		expect(dayUseOf(plainGame(), 'runawayheiress', testGameCharacters())).toEqual({
			who: 'guesser',
			spentToken: 'Guess Used'
		});
	});

	it('reads a custom character’s own block', () => {
		const custom = lookupOf('marksman', { dayUse: { who: 'chosen' } });
		expect(dayUseWho(plainGame(), 'marksman', custom)).toBe('chosen');
	});
});

describe('dayUseSuggestion', () => {
	const today = () => {
		const { session, ctx, seats } = newGame(['Ana', 'Ben', 'Cat', 'Dan']);
		const nominate = (nominator: string, nominee: string): Command => ({
			type: 'Nominate',
			nominator,
			nominee
		});
		const s = run(session, ctx, nominate(seats[1], seats[0]), nominate(seats[2], seats[3]));
		return { game: s.game, seats };
	};

	it('fills in the nominator of the seat, and the nominee of another player', () => {
		const { game, seats } = today();
		expect(dayUseSuggestion(game, seats[0], 'nominator')).toBe(seats[1]);
		expect(dayUseSuggestion(game, seats[0], 'nominee')).toBe(seats[3]);
		// The Circuit Judge's own nomination does not count: "if another player nominated".
		expect(dayUseSuggestion(game, seats[2], 'nominee')).toBe(seats[0]);
	});

	it('fills in whom the seat nominated (the Battering Ram nominates once)', () => {
		const { game, seats } = today();
		expect(dayUseSuggestion(game, seats[1], 'nominated')).toBe(seats[0]);
		expect(dayUseSuggestion(game, seats[0], 'nominated')).toBeUndefined();
	});

	it('knows nothing of a choice, or of a nomination not logged', () => {
		const { game, seats } = today();
		expect(dayUseSuggestion(game, seats[0], 'chosen')).toBeUndefined();
		expect(dayUseSuggestion(game, seats[2], 'nominator')).toBeUndefined();
	});
});

describe('dayUseDeath', () => {
	const cast = (...ids: string[]) => {
		const { session, ctx, seats } = newGame(ids.map((_, i) => `P${i}`));
		const s = run(
			session,
			ctx,
			...ids.map((characterId, i): Command => ({
				type: 'AssignCharacter',
				seatId: seats[i],
				characterId
			}))
		);
		return { game: s.game, seats, ctx, session: s };
	};

	it('kills the Demon the Gunfighter shoots, and nobody else', () => {
		const { game, seats } = cast('gunfighter', 'outlaw', 'cardcounter', 'railroadtycoon');
		expect(dayUseDeath(game, 'gunfighter', seats[1], characters)).toBe('dies');
		expect(dayUseDeath(game, 'gunfighter', seats[2], characters)).toBe('no');
	});

	it('leaves a Loner shot by the Gunfighter to the Storyteller', () => {
		// The Loner might register as the Demon.
		const { game, seats } = cast('gunfighter', 'outlaw', 'loner', 'railroadtycoon');
		expect(dayUseDeath(game, 'gunfighter', seats[2], characters)).toBe('maybe');
	});

	it('kills anyone but the Demon the Battering Ram nominates, and nobody already dead', () => {
		const { game, seats, ctx, session } = cast(
			'batteringram',
			'outlaw',
			'cardcounter',
			'railroadtycoon'
		);
		expect(dayUseDeath(game, 'batteringram', seats[2], characters)).toBe('dies');
		expect(dayUseDeath(game, 'batteringram', seats[1], characters)).toBe('no');
		const dead = run(session, ctx, { type: 'SetDead', seatId: seats[2], dead: true });
		expect(dayUseDeath(dead.game, 'batteringram', seats[2], characters)).toBe('no');
	});
});

describe('correctGuesses', () => {
	it('counts a guess right only when it names the true character (a Drunk is the Drunk)', () => {
		const { session, ctx, seats } = newGame(['Ana', 'Ben', 'Cat']);
		const s = run(
			session,
			ctx,
			...(['tipster', 'barkeep', 'hexer'] as const).map((characterId, i): Command => ({
				type: 'AssignCharacter',
				seatId: seats[i],
				characterId
			})),
			{
				type: 'AddReminder',
				seatId: seats[1],
				reminder: { characterId: 'impostor', label: 'Is The Impostor' }
			}
		);
		expect(
			correctGuesses(
				s.game,
				[
					{ seatId: seats[1], characterId: 'barkeep' },
					{ seatId: seats[2], characterId: 'hexer' }
				],
				characters
			)
		).toEqual([{ seatId: seats[2], characterId: 'hexer' }]);
	});

	// Wiki Tipster example 2, paraphrased: one player guessed as two characters, and a second
	// player as one of the same characters; only one of the three is right.
	it('takes several guesses of one player, and counts the same guess twice', () => {
		const { session, ctx, seats } = newGame(['Ana', 'Ben', 'Cat']);
		const s = run(
			session,
			ctx,
			...(['tipster', 'taxidermist', 'cardcounter'] as const).map((characterId, i): Command => ({
				type: 'AssignCharacter',
				seatId: seats[i],
				characterId
			}))
		);
		const guesses = [
			{ seatId: seats[1], characterId: 'taxidermist' },
			{ seatId: seats[1], characterId: 'hexer' },
			{ seatId: seats[2], characterId: 'taxidermist' },
			{ seatId: seats[1], characterId: 'taxidermist' }
		];
		// Trevor, 2026-11-02: the same guess made twice is two guesses, so it counts twice.
		expect(correctGuesses(s.game, guesses, characters)).toEqual([
			{ seatId: seats[1], characterId: 'taxidermist' },
			{ seatId: seats[1], characterId: 'taxidermist' }
		]);
	});
});

describe('guessLimit', () => {
	it('is 5 for the Tipster, from its rules block', () => {
		expect(guessLimit(plainGame(), 'tipster', testGameCharacters())).toBe(5);
		expect(guessLimit(plainGame(), 'rumourmonger', testGameCharacters())).toBeUndefined();
	});
});
