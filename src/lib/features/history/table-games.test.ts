import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startGame } from '#lib/core/elections/game.ts';
import { electionRules } from '#lib/core/elections/rules.ts';
import { startCards, type CardGame } from '#lib/core/one-night/cards.ts';
import { startDice, type DiceGame } from '#lib/core/one-night/dice.ts';
import { nightRules } from '#lib/core/one-night/rules.ts';
import { askRules } from '#lib/core/word-games/ask-rules.ts';
import {
	allLooked,
	askTimeUp,
	finderJudged,
	foundWord,
	nameSeat,
	startAsk
} from '#lib/core/word-games/ask.ts';
import { guessed, startClues, voted } from '#lib/core/word-games/clues.ts';
import { wordRules } from '#lib/core/word-games/rules.ts';
import { bluffRules } from '#lib/core/word-games/bluff-rules.ts';
import { startBluff } from '#lib/core/word-games/bluff.ts';
import { quickRules } from '#lib/core/word-games/quick-rules.ts';
import { nextTurn, startQuick } from '#lib/core/word-games/quick.ts';
import { placeRules } from '#lib/core/word-games/place-rules.ts';
import { startPlaces } from '#lib/core/word-games/place.ts';
import { gameName, teamName, teamSide, winningTeams } from './history-games.ts';
import {
	askResult,
	cardNightResult,
	diceNightResult,
	electionResult,
	clueResult,
	quickResult,
	placeResult,
	bluffResult
} from './table-games.ts';
import { keepOnEnd, tableRecords } from './table-records.ts';
import { tableGame } from '#lib/features/modes/table-games.ts';

const players = ['Ana', 'Ben', 'Cy', 'Dee', 'Eve'];
const first = () => 0;
const places = { players, rounds: 1, counts: {}, list: 'places' };
const wonBy = (seats: { won: boolean }[]) => seats.flatMap((s, i) => (s.won ? [i] : []));

describe('the games played without a board, as History counts them', () => {
	it('names every game and its teams in its own words', () => {
		const ids = ['imposter', 'crossed-wires', 'spyfall', 'insider', 'werewords', 'fake-artist'];
		for (const id of [...ids, 'one-night', 'cheese-thief', 'crooked-council']) {
			expect(gameName(id)).not.toBe(id);
			expect(tableGame(id)?.teams.length).toBeGreaterThan(1);
		}
		expect(teamName('spyfall', 'spy')).toBe('Spy');
		expect(teamName('crooked-council', 'outlaw')).toBe('Outlaws');
		expect(teamSide('imposter', 'imposter')).toBe('evil');
		expect(teamSide('crossed-wires', 'dead-line')).toBeUndefined();
	});

	it('Imposter: a caught Imposter who misses the word loses to the players', () => {
		const game = startClues(wordRules('imposter'), places, first);
		expect(clueResult(game)).toBeUndefined();
		const imposter = game.round.roles.indexOf('imposter');
		const ended = clueResult(guessed(voted(game, imposter), false));
		expect(ended?.winner).toBe('players');
		expect(ended?.seats[imposter]).toMatchObject({ team: 'imposter', won: false });
		expect(wonBy(ended?.seats ?? [])).toHaveLength(players.length - 1);
		// A missed Imposter escapes and wins alone.
		expect(clueResult(voted(game, null))?.winner).toBe('imposter');
	});

	it('Spyfall: the Spy wins on a framed player or a named place, and loses when caught', () => {
		const game = startPlaces(placeRules('spyfall'), { players, seconds: 480 }, first);
		const end = (outcome: 'caught' | 'framed' | 'named' | 'missed' | 'escaped') =>
			placeResult({ ...game, round: { ...game.round, outcome, phase: 'done' } })?.winner;
		expect(placeResult(game)).toBeUndefined();
		expect(end('framed')).toBe('spy');
		expect(end('named')).toBe('spy');
		expect(end('escaped')).toBe('spy');
		expect(end('caught')).toBe('players');
		expect(end('missed')).toBe('players');
	});

	it('Insider: a lost word has no winner; a caught Insider loses to the Master and Commons', () => {
		const game = startAsk(askRules('insider'), { players, list: 'places', seconds: 300 }, first);
		expect(askResult(game)).toBeUndefined();
		const lost = askResult(askTimeUp(allLooked(game), 0));
		expect(lost?.winner).toBeUndefined();
		expect(wonBy(lost?.seats ?? [])).toEqual([]);
		const insider = game.round.roles.indexOf('insider');
		const judged = (yes: boolean) =>
			askResult(finderJudged(foundWord(allLooked(game), 0, insider), yes));
		expect(judged(true)?.winner).toBe('commons');
		expect(judged(true)?.seats[game.round.answerer]).toMatchObject({
			role: 'master',
			roleName: 'Master',
			won: true
		});
		expect(judged(false)?.winner).toBe('insider');
	});

	it('Werewords: the werewolves win by naming the Seer, the village by finding a werewolf', () => {
		const game = allLooked(
			startAsk(askRules('werewords'), { players, list: 'places', seconds: 240 }, first)
		);
		const { roles } = game.round;
		const found = askResult(nameSeat(foundWord(game, 0), roles.indexOf('seer')));
		expect(found?.winner).toBe('werewolves');
		const caught = askResult(nameSeat(askTimeUp(game, 0), roles.indexOf('werewolf')));
		expect(caught?.winner).toBe('village');
		expect(caught?.seats[roles.indexOf('seer')]).toMatchObject({ role: 'seer', team: 'village' });
	});

	it('Crossed Wires: the Dead Line wins with the Crossed Wires, or alone', () => {
		const game = startClues(
			wordRules('crossed-wires'),
			{ ...places, counts: { 'crossed-wire': 1, 'dead-line': 1 } },
			first
		);
		const deadLine = game.round.roles.indexOf('dead-line');
		const end = (outcome: 'caught' | 'escaped' | 'guessed') =>
			clueResult({
				...game,
				round: {
					...game.round,
					outcome,
					out: [0, deadLine],
					voted: deadLine,
					turn: 2,
					phase: 'done'
				}
			});
		expect(end('escaped')?.winner).toBe('crossed-wires');
		expect(end('escaped')?.seats[deadLine]).toMatchObject({ team: 'dead-line', won: true });
		expect(end('guessed')?.winner).toBe('dead-line');
		expect(wonBy(end('guessed')?.seats ?? [])).toEqual([deadLine]);
		expect(end('caught')).toMatchObject({ winner: 'operators', rounds: 2 });
		expect(end('caught')?.seats[0].dead).toBe(true);
	});

	it('A Fake Artist: the Question Master wins with the Fake Artist', () => {
		const game = startClues(wordRules('fake-artist'), { ...places, list: 'master' }, first);
		const { roles, master = -1 } = game.round;
		const fake = roles.indexOf('fake');
		const ended = clueResult({
			...game,
			round: { ...game.round, outcome: 'escaped', phase: 'done' }
		});
		expect(ended?.winner).toBe('fake');
		expect(wonBy(ended?.seats ?? []).sort()).toEqual([fake, master].sort());
		expect(ended?.seats[master]).toMatchObject({ role: 'master', roleName: 'Question Master' });
	});

	it('Heads Up!: whoever has the most points wins, on no side', () => {
		const game = startQuick(quickRules('heads-up'), {
			players: ['Alex', 'Bea'],
			seconds: 60,
			list: 'movies'
		});
		expect(quickResult(game)).toBeUndefined();
		const alex = { ...game, turn: { ...game.turn, words: [{ word: 'Jaws', got: true }] } };
		const ended = quickResult(nextTurn(nextTurn(alex)));
		expect(ended?.winner).toBeUndefined();
		expect(wonBy(ended?.seats ?? [])).toEqual([0]);
	});

	it('Fool’s Gold: the most points wins once everyone has guessed', () => {
		const game = startBluff(bluffRules('fools-gold'), { players, turns: 1, kind: 'all' }, first);
		const last = { ...game, points: players.map((_, seat) => (seat === 2 ? 5 : 1)) };
		const done = { ...last, turn: { ...last.turn, phase: 'done' as const } };
		expect(bluffResult(done)).toBeUndefined();
		const ended = bluffResult({ ...done, at: players.length });
		expect(ended?.winner).toBeUndefined();
		expect(wonBy(ended?.seats ?? [])).toEqual([2]);
	});

	it('One Night: several sides can win at once', () => {
		const game: CardGame = {
			...startCards(
				nightRules('one-night'),
				{ players: ['Ana', 'Ben', 'Cy'], cards: { werewolf: 1, tanner: 1, villager: 3, seer: 1 } },
				first
			),
			dealt: [
				{ role: 'werewolf' },
				{ role: 'tanner' },
				{ role: 'villager' },
				{ role: 'villager' },
				{ role: 'villager' },
				{ role: 'villager' }
			],
			out: [0, 1],
			phase: 'done'
		};
		const ended = cardNightResult(game);
		expect(ended?.winner).toBeUndefined();
		expect(ended?.seats.map((s) => s.team)).toEqual(['werewolf', 'tanner', 'village']);
		expect(wonBy(ended?.seats ?? [])).toEqual([1, 2]);
	});

	it('Cheese Thief: the Thief wins with their Followers', () => {
		const game: DiceGame = {
			...startDice(nightRules('cheese-thief'), { players, optional: [] }, first),
			roles: ['thief', 'sleepyhead', 'sleepyhead', 'sleepyhead', 'sleepyhead'],
			out: [1],
			phase: 'done'
		};
		const ended = diceNightResult(game);
		expect(ended?.winner).toBe('thief');
		expect(ended?.seats[0]).toMatchObject({ role: 'thief', team: 'thief', won: true });
	});

	it('Crooked Council: the winning team, by each seat’s role', () => {
		const rules = electionRules('crooked-council');
		if (!rules) throw new Error('no Crooked Council');
		const game = startGame(rules, players, first);
		expect(electionResult(game)).toBeUndefined();
		const ended = electionResult({
			...game,
			phase: 'over',
			round: 6,
			winner: { team: 'settler', reason: 'track' }
		});
		expect(ended).toMatchObject({ game: 'crooked-council', winner: 'settler', rounds: 6 });
		const settlers = ended?.seats.filter((s) => s.team === 'settler') ?? [];
		expect(settlers.length).toBe(3);
		expect(settlers.every((s) => s.won && s.roleName === 'Settler')).toBe(true);
	});
});

describe('keeping their records on this device', () => {
	beforeEach(() => {
		const items = new Map<string, string>();
		vi.stubGlobal('localStorage', {
			getItem: (key: string) => items.get(key) ?? null,
			setItem: (key: string, value: string) => void items.set(key, value),
			removeItem: (key: string) => void items.delete(key)
		});
	});
	afterEach(() => vi.unstubAllGlobals());

	it('keeps a record once, as the game ends', () => {
		const game = startClues(wordRules('imposter'), places, first);
		const ended = voted(game, null);
		keepOnEnd(undefined, game, clueResult);
		expect(tableRecords()).toEqual([]);
		keepOnEnd(game, ended, clueResult);
		keepOnEnd(ended, ended, clueResult);
		const records = tableRecords();
		expect(records).toHaveLength(1);
		expect(records[0]).toMatchObject({ game: 'imposter', winner: 'imposter' });
		expect(winningTeams(records[0])).toEqual(['imposter']);
	});

	it('reads a record in another format as none', () => {
		localStorage.setItem('grim-games:table-records:v1', JSON.stringify([{ recordVersion: 0 }]));
		expect(tableRecords()).toEqual([]);
	});
});
