import { listed, QUESTION_KINDS } from '#lib/core/testing/word-games/lists.ts';
import { describe, expect, it } from 'vitest';
import {
	askRules,
	electionRules,
	goldRules,
	heartsRules,
	nightRules,
	placeRules,
	quickRules,
	wordRules
} from '#lib/core/testing/games/game-files.test-support.ts';
import { startGame } from '#lib/core/elections/game.ts';
import { startCards, type CardGame } from '#lib/core/one-night/cards.ts';
import { startDice, type DiceGame } from '#lib/core/one-night/dice.ts';
import {
	allLooked,
	askTimeUp,
	finderJudged,
	foundWord,
	nameSeat,
	startAsk
} from '#lib/core/word-games/ask.ts';
import { guessed, startClues, voted } from '#lib/core/word-games/clues.ts';
import { startBluff } from '#lib/core/word-games/bluff.ts';
import { nextTurn, startQuick } from '#lib/core/word-games/quick.ts';
import { startTricks } from '#lib/core/trick-games/game.ts';
import { startPlaces } from '#lib/core/word-games/place.ts';
import {
	askResult,
	cardNightResult,
	diceNightResult,
	electionResult,
	clueResult,
	quickResult,
	trickResult,
	placeResult,
	bluffResult
} from './table-results.ts';

const players = ['Ana', 'Ben', 'Cy', 'Dee', 'Eve'];
const first = () => 0;
const places = { players, rounds: 1, counts: {}, ...listed('places') };
const wonBy = (seats: { won: boolean }[]) => seats.flatMap((s, i) => (s.won ? [i] : []));

describe('the games played without a board, by who won', () => {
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

	it('Out of Place: the Stranger wins on a framed player or a named place, and loses when caught', () => {
		const game = startPlaces(placeRules(), { players, seconds: 480 }, first);
		const end = (outcome: 'caught' | 'framed' | 'named' | 'missed' | 'escaped') =>
			placeResult({ ...game, round: { ...game.round, outcome, phase: 'done' } })?.winner;
		expect(placeResult(game)).toBeUndefined();
		expect(end('framed')).toBe('stranger');
		expect(end('named')).toBe('stranger');
		expect(end('escaped')).toBe('stranger');
		expect(end('caught')).toBe('locals');
		expect(end('missed')).toBe('locals');
	});

	it('Leading Question: a lost word has no winner; a caught Tipster loses to the Host and Regulars', () => {
		const game = startAsk(
			askRules('leading-question'),
			{ players, ...listed('places'), seconds: 300 },
			first
		);
		expect(askResult(game)).toBeUndefined();
		const lost = askResult(askTimeUp(allLooked(game), 0));
		expect(lost?.winner).toBeUndefined();
		expect(wonBy(lost?.seats ?? [])).toEqual([]);
		const tipster = game.round.roles.indexOf('tipster');
		const judged = (yes: boolean) =>
			askResult(finderJudged(foundWord(allLooked(game), 0, tipster), yes));
		expect(judged(true)?.winner).toBe('regulars');
		expect(judged(true)?.seats[game.round.answerer]).toMatchObject({
			role: 'master',
			roleName: 'Host',
			won: true
		});
		expect(judged(false)?.winner).toBe('tipster');
	});

	it('Moonword: the werewolves win by naming the Seer, the village by finding a werewolf', () => {
		const game = allLooked(
			startAsk(askRules('moonword'), { players, ...listed('places'), seconds: 240 }, first)
		);
		const { roles } = game.round;
		const found = askResult(nameSeat(foundWord(game, 0), roles.indexOf('seer')));
		expect(found?.winner).toBe('werewolves');
		const caught = askResult(nameSeat(askTimeUp(game, 0), roles.indexOf('werewolf')));
		expect(caught?.winner).toBe('village');
		expect(caught?.seats[roles.indexOf('seer')]).toMatchObject({
			role: 'seer',
			team: 'village'
		});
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

	it('Sketchy Character: the Patron wins with the Phony', () => {
		const game = startClues(wordRules('sketchy-character'), { ...places, list: 'master' }, first);
		const { roles, master = -1 } = game.round;
		const phony = roles.indexOf('phony');
		const ended = clueResult({
			...game,
			round: { ...game.round, outcome: 'escaped', phase: 'done' }
		});
		expect(ended?.winner).toBe('phony');
		expect(wonBy(ended?.seats ?? []).sort()).toEqual([phony, master].sort());
		expect(ended?.seats[master]).toMatchObject({ role: 'master', roleName: 'Patron' });
	});

	it('Under Your Hat: whoever has the most points wins, on no side', () => {
		const game = startQuick(quickRules(), {
			players: ['Alex', 'Bea'],
			seconds: 60,
			...listed('movies')
		});
		expect(quickResult(game, 'Player')).toBeUndefined();
		const alex = { ...game, turn: { ...game.turn, words: [{ word: 'Jaws', got: true }] } };
		const ended = quickResult(nextTurn(nextTurn(alex)), 'Player');
		expect(ended?.winner).toBeUndefined();
		expect(wonBy(ended?.seats ?? [])).toEqual([0]);
	});

	it('Fool’s Gold: the most points wins once everyone has guessed', () => {
		const game = startBluff(
			goldRules(),
			{ players, turns: 1, kind: 'all', packs: QUESTION_KINDS },
			first
		);
		const last = { ...game, points: players.map((_, seat) => (seat === 2 ? 5 : 1)) };
		const done = { ...last, turn: { ...last.turn, phase: 'done' as const } };
		expect(bluffResult(done, 'Player')).toBeUndefined();
		const ended = bluffResult({ ...done, at: players.length }, 'Player');
		expect(ended?.winner).toBeUndefined();
		expect(wonBy(ended?.seats ?? [])).toEqual([2]);
	});

	it('Hearts: the fewest points wins, once someone has enough to end it', () => {
		const game = startTricks(heartsRules(), players.slice(0, 4), first);
		expect(trickResult(game, 'Player')).toBeUndefined();
		const done = { ...game, phase: 'done' as const, scores: [[26, 104, 9, 40]] };
		expect(wonBy(trickResult(done, 'Player')?.seats ?? [])).toEqual([2]);
	});

	it('Before Sunup: several sides can win at once', () => {
		const game: CardGame = {
			...startCards(
				nightRules('before-sunup'),
				{
					players: ['Ana', 'Ben', 'Cy'],
					cards: { outlaw: 1, 'glory-hound': 1, settler: 3, tracker: 1 }
				},
				first
			),
			dealt: [
				{ role: 'outlaw' },
				{ role: 'glory-hound' },
				{ role: 'settler' },
				{ role: 'settler' },
				{ role: 'settler' },
				{ role: 'settler' }
			],
			out: [0, 1],
			phase: 'done'
		};
		const ended = cardNightResult(game);
		expect(ended?.winner).toBeUndefined();
		expect(ended?.seats.map((s) => s.team)).toEqual(['outlaw', 'glory-hound', 'town']);
		expect(wonBy(ended?.seats ?? [])).toEqual([1, 2]);
	});

	it('Pie Thief: the Thief wins with their Helpers', () => {
		const game: DiceGame = {
			...startDice(nightRules('pie-thief'), { players, optional: [] }, first),
			roles: ['thief', 'farmhand', 'farmhand', 'farmhand', 'farmhand'],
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
