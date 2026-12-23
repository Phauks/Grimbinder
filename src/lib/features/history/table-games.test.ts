import {
	askRules,
	electionRules,
	goldRules,
	nightRules,
	placeRules,
	quickRules,
	wordRules
} from '#lib/core/testing/games/game-files.test-support.ts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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
import { placeFileValue } from '#lib/core/modes/place-file.test-support.ts';
import { wordFileValue } from '#lib/core/modes/word-file.test-support.ts';
import { customGames } from '#lib/features/modes/custom-games.svelte.ts';

const players = ['Ana', 'Ben', 'Cy', 'Dee', 'Eve'];
const first = () => 0;
const places = { players, rounds: 1, counts: {}, list: 'places' };
const wonBy = (seats: { won: boolean }[]) => seats.flatMap((s, i) => (s.won ? [i] : []));

describe('the games played without a board, as History counts them', () => {
	it('names a game from the Library and its teams in its own words', () => {
		customGames.add(placeFileValue());
		customGames.add(wordFileValue('sketchy-character'));
		expect(gameName('where-are-we')).toBe('Where Are We');
		expect(teamName('where-are-we', 'stranger')).toBe('Stranger');
		expect(teamSide('odd-one', 'phony')).toBe('evil');
		expect(teamSide('odd-one', 'dead-line')).toBeUndefined();
		customGames.remove('where-are-we');
		customGames.remove('odd-one');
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
			{ players, list: 'places', seconds: 300 },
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
			startAsk(askRules('moonword'), { players, list: 'places', seconds: 240 }, first)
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
			list: 'movies'
		});
		expect(quickResult(game)).toBeUndefined();
		const alex = { ...game, turn: { ...game.turn, words: [{ word: 'Jaws', got: true }] } };
		const ended = quickResult(nextTurn(nextTurn(alex)));
		expect(ended?.winner).toBeUndefined();
		expect(wonBy(ended?.seats ?? [])).toEqual([0]);
	});

	it('Fool’s Gold: the most points wins once everyone has guessed', () => {
		const game = startBluff(goldRules(), { players, turns: 1, kind: 'all' }, first);
		const last = { ...game, points: players.map((_, seat) => (seat === 2 ? 5 : 1)) };
		const done = { ...last, turn: { ...last.turn, phase: 'done' as const } };
		expect(bluffResult(done)).toBeUndefined();
		const ended = bluffResult({ ...done, at: players.length });
		expect(ended?.winner).toBeUndefined();
		expect(wonBy(ended?.seats ?? [])).toEqual([2]);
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
