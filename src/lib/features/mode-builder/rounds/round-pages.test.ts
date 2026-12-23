import { describe, expect, it } from 'vitest';
import { askRules } from '#lib/core/word-games/ask-rules.ts';
import { bluffRules } from '#lib/core/word-games/bluff-rules.ts';
import { placeRules } from '#lib/core/word-games/place-rules.ts';
import { quickRules } from '#lib/core/word-games/quick-rules.ts';
import { roomsRules } from '#lib/core/two-rooms/rules.ts';
import { readPages } from '../table/read-pages.test-support.ts';
import type { RoundGame } from './round-games.ts';
import { roundPages } from './round-pages.ts';
import { roundOf } from './round-screens.ts';

const GAMES: Record<string, RoundGame> = {
	insider: { kind: 'ask', game: askRules('insider') },
	werewords: { kind: 'ask', game: askRules('werewords') },
	spyfall: { kind: 'place', game: placeRules('spyfall') },
	'heads-up': { kind: 'quick', game: quickRules('heads-up') },
	'sounds-fishy': { kind: 'bluff', game: bluffRules('sounds-fishy') },
	'two-rooms': { kind: 'rooms', game: roomsRules('two-rooms'), plan: 0, chosen: 7 }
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
		expect(asked).toEqual([true, true, true, true, true]);
	});

	it('games of questions: who is dealt what, and who is named', () => {
		const insider = pagesOf('insider');
		expect(insider.rows('cards', 'cards')).toEqual({ Commons: '5 players', Insider: '1 player' });
		expect(insider.cards('found')).toEqual(['finder', 'names']);
		expect(insider.cards('missed')).toEqual(['lost']);

		const werewords = pagesOf('werewords');
		expect(werewords.rows('cards', 'cards')).toEqual({
			Villagers: '4 players',
			Seer: '1 player',
			Werewolf: '2 players'
		});
		expect(werewords.step('cards', 'know-werewolves')?.title).toBe('Werewolves know each other');
		expect(werewords.rows('questions', 'answers')['Yes and No together']).toBe('36');
		expect(werewords.rows('found', 'names').Who).toBe('Werewolves');
		expect(werewords.rows('missed', 'names').Who).toBe('Everyone');
	});

	it('games of places: accusing, time running out, and points', () => {
		const game = pagesOf('spyfall');
		expect(game.rows('cards', 'cards')).toEqual({ Players: '6 players', Spy: '1 player' });
		expect(game.step('accuse', 'guess')?.title).toBe('Or the Spy names the place');
		expect(Object.keys(game.rows('points', 'points'))).toHaveLength(5);
	});

	it('games of made-up answers: turns start with fewer or more by table size', () => {
		const first = (players: number) =>
			Number(pagesOf('sounds-fishy', players).rows('setup', 'turns')['Starts with']);
		expect(first(4)).toBeGreaterThan(first(8));
	});

	it('games of two rooms: hostages each round, and the cards with their own way to win', () => {
		const game = pagesOf('two-rooms');
		expect(game.ids).toEqual(['setup', 'types', 'round-0', 'round-1', 'round-2', 'end', 'over']);
		expect(game.step('round-0', 'hostages')?.line).toBe('1 from each room, never the leader');
		expect(game.step('end', 'same')?.title).toBe(
			'Are the Bomber and the President in the same room?'
		);
		expect(game.rows('end', 'same')).toEqual({ Yes: 'Red team wins', No: 'Blue team wins' });
		expect(game.step('over', 'own-intern')?.line).toBe('Wins in the same room as the President');
	});
});
