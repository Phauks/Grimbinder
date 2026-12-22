/**
 * One Night: rules as https://rulespal.com/one-night-ultimate-werewolf/rulebook and its FAQ
 * (https://rulespal.com/one-night-ultimate-werewolf/faq) give them.
 */
import { dayClock, MAX_CLOCK_SECONDS, withClock } from './day-clock.ts';
import { describe, expect, it } from 'vitest';
import {
	cardCount,
	cardRole,
	CARDS_FORMAT,
	copy,
	learnedBy,
	look,
	lookOf,
	move,
	moveOf,
	nightCards,
	readCards,
	result,
	setupProblem,
	startCards,
	took,
	voted,
	wakesAs,
	type CardGame
} from './cards.ts';
import { nextTurn, roundFinished as finished } from './night.ts';
import { nightRules } from './rules.ts';

const RULES = nightRules('one-night');
const NAMES = ['Alex', 'Bea', 'Cal', 'Dee', 'Eli', 'Fay', 'Gus', 'Hal', 'Ivy', 'Jo'];

/** A game dealt exactly `seats` to the players, then `centre`, in its first pass. */
function dealt(seats: string[], centre: string[] = ['villager', 'villager', 'villager']) {
	return {
		format: CARDS_FORMAT,
		game: 'one-night',
		players: NAMES.slice(0, seats.length),
		dealt: [...seats, ...centre].map((role) => ({ role })),
		choices: seats.map(() => ({})),
		phase: 'night',
		done: seats.map(() => false)
	} as CardGame;
}

const roleAtDawn = (game: CardGame, place: number) => cardRole(nightCards(game).dawn[place]);

describe('setup', () => {
	const players = ['Alex', 'Bea', 'Cal'];
	it('needs one card per player and three for the centre', () => {
		expect(setupProblem(RULES, { players, cards: { werewolf: 2, seer: 1, villager: 2 } })).toBe(
			'cards'
		);
		expect(setupProblem(RULES, { players, cards: { werewolf: 2, seer: 1, villager: 3 } })).toBe(
			undefined
		);
	});
	it('keeps each role to its copies in the box', () => {
		expect(setupProblem(RULES, { players, cards: { werewolf: 2, seer: 2, villager: 2 } })).toBe(
			'cards'
		);
	});
	it('plays with 3 to 10 players, each named once', () => {
		expect(setupProblem(RULES, { players: ['A', 'B'], cards: { villager: 3, werewolf: 2 } })).toBe(
			'players'
		);
		expect(setupProblem(RULES, { players: ['A', 'a', 'B'], cards: {} })).toBe('names');
	});
	it('deals every card: one each, three in the centre', () => {
		const cards = { werewolf: 2, seer: 1, robber: 1, troublemaker: 1, villager: 3 } as const;
		const game = startCards(RULES, { players: NAMES.slice(0, 5), cards });
		expect(game.dealt).toHaveLength(cardCount(RULES, cards));
		expect(game.phase).toBe('night');
	});
});

describe('the night', () => {
	it('two rounds, everyone finishing each in any order, then the day', () => {
		let game = dealt(['villager', 'werewolf', 'seer']);
		expect(nextTurn(game)).toBe(0);
		for (const seat of [2, 0, 2]) game = finished(game, seat);
		expect(game.phase).toBe('night');
		expect(nextTurn(game)).toBe(1);
		game = finished(game, 1);
		expect(game.phase).toBe('learn');
		for (const seat of [0, 1, 2]) game = finished(game, seat);
		expect(game.phase).toBe('day');
		expect(finished(game, 0)).toBe(game);
	});

	it('Werewolves see each other; the Minion sees them; a lone Werewolf may look at the centre', () => {
		const two = dealt(['werewolf', 'werewolf', 'minion', 'villager']);
		expect(learnedBy(two, 0)).toEqual([{ kind: 'group', role: 'werewolf', seats: [1] }]);
		expect(learnedBy(two, 2)).toEqual([{ kind: 'group', role: 'werewolf', seats: [0, 1] }]);
		expect(lookOf(two, 0)).toBeUndefined();
		let lone = dealt(['werewolf', 'villager', 'villager'], ['seer', 'werewolf', 'drunk']);
		expect(lookOf(lone, 0)).toEqual({ seats: [], centre: 1, optional: true });
		lone = look(lone, 0, [4]);
		expect(learnedBy(lone, 0)).toEqual([
			{ kind: 'group', role: 'werewolf', seats: [] },
			{ kind: 'looked', cards: [{ place: 4, role: 'werewolf' }] }
		]);
	});

	it('Masons see each other; a lone Mason knows the other is in the centre', () => {
		expect(learnedBy(dealt(['mason', 'mason', 'villager']), 1)).toEqual([
			{ kind: 'group', role: 'mason', seats: [0] }
		]);
		expect(learnedBy(dealt(['mason', 'villager', 'villager']), 0)).toEqual([
			{ kind: 'group', role: 'mason', seats: [] }
		]);
	});

	it('the Seer looks at one player’s card or two centre cards', () => {
		let game = dealt(['seer', 'werewolf', 'villager'], ['robber', 'tanner', 'drunk']);
		expect(lookOf(game, 0)).toEqual({ seats: [1, 2], centre: 2, optional: false });
		game = look(game, 0, [3, 5]);
		expect(learnedBy(game, 0)).toEqual([
			{
				kind: 'looked',
				cards: [
					{ place: 3, role: 'robber' },
					{ place: 5, role: 'drunk' }
				]
			}
		]);
	});

	it('the Robber swaps with a player and sees their new card; the robbed player is now the Robber', () => {
		let game = dealt(['robber', 'werewolf', 'villager']);
		expect(moveOf(game, 0)).toEqual({ places: [1, 2], count: 1, optional: true, with: 'player' });
		game = move(game, 0, [1]);
		expect(learnedBy(game, 0)).toEqual([{ kind: 'took', place: 1, role: 'werewolf' }]);
		expect(roleAtDawn(game, 0)).toBe('werewolf');
		expect(roleAtDawn(game, 1)).toBe('robber');
		expect(learnedBy(move(dealt(['robber', 'villager', 'villager']), 0, []), 0)).toEqual([
			{ kind: 'kept' }
		]);
	});

	it('the Robber sees what they took, not what the Troublemaker later swaps in', () => {
		let game = dealt(['robber', 'werewolf', 'troublemaker', 'villager']);
		game = move(game, 0, [1]);
		game = move(game, 2, [0, 3]);
		expect(learnedBy(game, 0)).toEqual([{ kind: 'took', place: 1, role: 'werewolf' }]);
		expect(roleAtDawn(game, 0)).toBe('villager');
		expect(roleAtDawn(game, 3)).toBe('werewolf');
	});

	it('the Insomniac sees their own card at the end of the night', () => {
		let game = dealt(['insomniac', 'troublemaker', 'werewolf']);
		game = move(game, 1, [0, 2]);
		expect(learnedBy(game, 0)).toEqual([{ kind: 'own', role: 'werewolf' }]);
	});

	it('the Drunk swaps with a centre card without looking', () => {
		let game = dealt(['drunk', 'villager', 'villager'], ['werewolf', 'seer', 'tanner']);
		expect(moveOf(game, 0)).toEqual({
			places: [3, 4, 5],
			count: 1,
			optional: false,
			with: 'centre'
		});
		game = move(game, 0, [3]);
		expect(learnedBy(game, 0)).toEqual([{ kind: 'nothing' }]);
		expect(roleAtDawn(game, 0)).toBe('werewolf');
	});

	it('the Doppelgänger copies a card and acts as it, first in the night', () => {
		let game = dealt(['doppelganger', 'robber', 'werewolf', 'seer']);
		game = copy(game, 0, 1);
		expect(wakesAs(game, 0)).toBe('robber');
		expect(moveOf(game, 0)?.count).toBe(1);
		game = move(game, 0, [2]);
		// Before the Seer looks: the Seer sees the Doppelgänger's card where the Werewolf was.
		game = look(game, 3, [2]);
		expect(learnedBy(game, 3)).toEqual([{ kind: 'looked', cards: [{ place: 2, role: 'robber' }] }]);
		expect(learnedBy(game, 0)).toEqual([
			{ kind: 'copied', seat: 1, role: 'robber' },
			{ kind: 'took', place: 2, role: 'werewolf' }
		]);
		// The real Robber still wakes, as the card they were dealt.
		game = move(game, 1, [0]);
		expect(learnedBy(game, 1)).toEqual([{ kind: 'took', place: 0, role: 'werewolf' }]);
	});

	it('a Doppelgänger-Werewolf wakes with the Werewolves, so none is alone', () => {
		const game = copy(dealt(['doppelganger', 'werewolf', 'minion']), 0, 1);
		expect(lookOf(game, 1)).toBeUndefined();
		expect(learnedBy(game, 1)).toEqual([{ kind: 'group', role: 'werewolf', seats: [0] }]);
		expect(learnedBy(game, 2)).toEqual([{ kind: 'group', role: 'werewolf', seats: [0, 1] }]);
	});

	it('whoever ends with the Doppelgänger card is what it copied', () => {
		let game = dealt(['doppelganger', 'werewolf', 'troublemaker', 'villager']);
		game = copy(game, 0, 1);
		game = move(game, 2, [0, 3]);
		expect(roleAtDawn(game, 3)).toBe('werewolf');
	});
});

describe('the vote', () => {
	const day = (g: CardGame) => ({ ...g, phase: 'day' }) as CardGame;

	it('the village wins when a Werewolf dies', () => {
		const game = voted(day(dealt(['werewolf', 'minion', 'villager', 'seer'])), [0]);
		expect(game.phase).toBe('done');
		expect(result(game)).toEqual({ sides: ['village'], roles: [], winners: [2, 3] });
	});

	it('the Werewolves and the Minion win when no Werewolf dies, even if the Minion does', () => {
		const game = voted(day(dealt(['werewolf', 'minion', 'villager', 'seer'])), [1]);
		expect(result(game)).toEqual({ sides: ['werewolf'], roles: [], winners: [0, 1] });
	});

	it('no one dying, with no Werewolf among the players, is a village win', () => {
		const game = voted(
			day(dealt(['villager', 'seer', 'robber'], ['werewolf', 'werewolf', 'drunk'])),
			[]
		);
		expect(result(game).sides).toEqual(['village']);
	});

	it('with no Werewolves, the Minion wins if someone else dies, and nobody wins if both die', () => {
		const table = dealt(['minion', 'villager', 'seer'], ['werewolf', 'werewolf', 'drunk']);
		expect(result(voted(day(table), [1]))).toEqual({ sides: [], roles: ['minion'], winners: [0] });
		expect(result(voted(day(table), [0, 1]))).toEqual({ sides: [], roles: [], winners: [] });
	});

	it('a dead Tanner wins and stops the Werewolves winning', () => {
		const table = dealt(['werewolf', 'tanner', 'villager']);
		expect(result(voted(day(table), [1]))).toEqual({ sides: [], roles: ['tanner'], winners: [1] });
		expect(result(voted(day(table), [0, 1]))).toEqual({
			sides: ['village'],
			roles: ['tanner'],
			winners: [1, 2]
		});
	});

	it('a dead Hunter takes who they pointed at, whatever their votes', () => {
		let game = voted(day(dealt(['hunter', 'werewolf', 'villager'])), [0]);
		expect(game.phase).toBe('takes');
		game = took(game, 1);
		expect(game.phase).toBe('done');
		expect(game.out).toEqual([0, 1]);
		expect(result(game).sides).toEqual(['village']);
	});

	it('the role at the end decides: a robbed Werewolf’s card wins for the Robber', () => {
		let game = move(dealt(['robber', 'werewolf', 'villager']), 0, [1]);
		game = voted(day(game), [1]);
		expect(result(game)).toEqual({ sides: ['werewolf'], roles: [], winners: [0] });
	});
});

it('reads a saved game of this format only', () => {
	const game = dealt(['villager', 'werewolf', 'seer']);
	expect(readCards(JSON.parse(JSON.stringify(game)))).toEqual(game);
	expect(readCards({ ...game, format: 0 })).toBeUndefined();
	expect(readCards(null)).toBeUndefined();
});

describe('day clock', () => {
	it('is any length the host sets, and none at 0', () => {
		expect(dayClock(95)).toEqual({ left: 95_000 });
		expect(dayClock(0)).toBeUndefined();
		expect(dayClock(undefined)).toBeUndefined();
		expect(dayClock(MAX_CLOCK_SECONDS + 10)).toEqual({ left: MAX_CLOCK_SECONDS * 1000 });
	});

	it('starts and stops, keeping the time left', () => {
		const game = { clock: { left: 60_000 } };
		const running = withClock(game, true, 1_000);
		expect(running.clock).toEqual({ left: 60_000, since: 1_000 });
		expect(withClock(running, false, 11_000).clock).toEqual({ left: 50_000 });
		expect(withClock({}, true, 0)).toEqual({});
	});
});
