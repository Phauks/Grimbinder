import {
	askRules,
	goldRules,
	heartsRules,
	placeRules,
	quickRules,
	roomsRules
} from '#lib/core/testing/games/game-files.test-support.ts';
import { describe, expect, it } from 'vitest';
import { readPages } from '../table/read-pages.test-support.ts';
import type { RoundGame } from './round-games.ts';
import { roundPages } from './round-pages.ts';
import { roundOf } from './round-screens.ts';

const GAMES: Record<string, RoundGame> = {
	'leading-question': { kind: 'ask', game: askRules('leading-question') },
	moonword: { kind: 'ask', game: askRules('moonword') },
	'out-of-place': { kind: 'place', game: placeRules() },
	'under-your-hat': { kind: 'quick', game: quickRules() },
	'fools-gold': { kind: 'bluff', game: goldRules() },
	hearts: { kind: 'trick', game: heartsRules() },
	'two-cabins': { kind: 'rooms', game: roomsRules(), plan: 0, chosen: 7 }
};
const pagesOf = (id: string, players = 7) => readPages(roundPages(GAMES[id]!, players));

describe('the pages of How it plays for a game played a round at a time', () => {
	it.each(Object.keys(GAMES))('%s: setting up, each screen of the round, and the end', (id) => {
		const { deal, screens } = roundOf(GAMES[id]!);
		const game = pagesOf(id);
		expect(game.ids).toEqual([
			'setup',
			...(deal ? [deal.id] : []),
			...screens.map((s) => s.id),
			'over'
		]);
		for (const page of game.ids) expect(game.steps(page), page).not.toHaveLength(0);
		expect(game.texts.filter((text) => /^\p{Ll}/u.test(text))).toEqual([]);
	});

	it('a question goes back to a card on its own page', () => {
		const asked = Object.keys(GAMES).flatMap((id) => {
			const game = pagesOf(id);
			return game.ids.flatMap((page) =>
				game.steps(page).flatMap(({ ask }) => (ask ? [game.cards(page).includes(ask.back)] : []))
			);
		});
		expect(asked).toEqual([true, true, true, true, true, true]);
	});

	it('games of questions: who is dealt what, and who is named', () => {
		const leading = pagesOf('leading-question');
		expect(leading.rows('cards', 'cards')).toEqual({ Regulars: '5 players', Tipster: '1 player' });
		expect(leading.cards('found')).toEqual(['finder', 'names']);
		expect(leading.cards('missed')).toEqual(['lost']);

		const moonword = pagesOf('moonword');
		expect(moonword.rows('cards', 'cards')).toEqual({
			Villagers: '4 players',
			Seer: '1 player',
			Werewolf: '2 players'
		});
		expect(moonword.step('cards', 'know-werewolves')?.title).toBe('Werewolves know each other');
		expect(moonword.rows('questions', 'answers')['Yes and No together']).toBe('36');
		expect(moonword.rows('found', 'names').Who).toBe('Werewolves');
		expect(moonword.rows('missed', 'names').Who).toBe('Everyone');
	});

	it('games of places: accusing, time running out, and points', () => {
		const game = pagesOf('out-of-place');
		expect(game.rows('cards', 'cards')).toEqual({ Locals: '6 players', Stranger: '1 player' });
		expect(game.step('accuse', 'guess')?.title).toBe('Or the Stranger names the place');
		expect(Object.keys(game.rows('points', 'points'))).toHaveLength(5);
	});

	it('games of made-up answers: turns start with fewer or more by table size', () => {
		const first = (players: number) =>
			Number(pagesOf('fools-gold', players).rows('setup', 'turns')['Starts with']);
		expect(first(4)).toBeGreaterThan(first(8));
	});

	it('games of tricks: what is passed, who leads and takes, and what cards are worth', () => {
		const game = pagesOf('hearts', 4);
		expect(game.cards('deal')).toEqual(['hand', 'pass']);
		expect(game.step('play', 'leads')?.line).toBe('Whoever has a card');
		expect(game.step('play', 'takes')?.line).toBe('The highest of the suit led');
		expect(game.rows('points', 'count')).toEqual({ Hearts: '1', 'Q of Spades': '13' });
		expect(game.step('over', 'points')?.line).toBe('Wins once someone has 100');
	});

	it('games of two rooms: hostages each round, and the cards with their own way to win', () => {
		const game = pagesOf('two-cabins');
		expect(game.ids).toEqual(['setup', 'types', 'round-0', 'round-1', 'round-2', 'end', 'over']);
		expect(game.step('round-0', 'hostages')?.line).toBe('1 from each room, never the leader');
		expect(game.step('end', 'same')?.title).toBe(
			'Are the Dynamiter and the Mayor in the same room?'
		);
		expect(game.rows('end', 'same')).toEqual({ Yes: 'Red team wins', No: 'Blue team wins' });
		expect(game.step('over', 'own-deputy')?.line).toBe('Wins in the same room as the Mayor');
	});
});
