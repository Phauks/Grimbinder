import { afterEach, describe, expect, it } from 'vitest';
import lastOrders from '#lib/core/data/games/last-orders.game.json' with { type: 'json' };
import { gameFileRuleset, type GameFile } from '#lib/core/modes/index.ts';
import { WEREWOLF, WEREWOLF_FILE } from '#lib/core/testing/games/index.ts';
import { setLibraryGames } from './ruleset/moved-games.ts';
import {
	builtInInfoTokens,
	infoTokenSetFile,
	isInfoTokenSetFile,
	MAX_SET_CARDS,
	readInfoTokenSet,
	setOfOwnCards
} from './info-token-sets.ts';
import { STANDARD_INFO_TOKENS } from './info-tokens.ts';

const set = {
	kind: 'info-tokens',
	format: 1,
	id: 'table-cards',
	name: 'Table cards',
	game: 'botc',
	author: 'Wildheart',
	cards: [
		{ id: 'sure', text: 'Are you sure?', group: 'questions', font: 'special-elite' },
		{
			id: 'pick',
			text: 'Pick one',
			group: 'actions',
			asks: { value: { kind: 'choices', options: ['Red', 'Blue'] } },
			answerOnly: true
		}
	]
};

afterEach(() => setLibraryGames(() => []));

describe('info token sets', () => {
	it('reads a set and writes the same file back', () => {
		const read = readInfoTokenSet(set);
		expect(read.ok).toBe(true);
		if (!read.ok) return;
		expect(read.set.cards.map((c) => c.group)).toEqual(['questions', 'actions']);
		expect(read.set.cards[1]?.asks?.value).toEqual({ kind: 'choices', options: ['Red', 'Blue'] });
		expect(infoTokenSetFile(read.set)).toEqual(set);
	});

	it("leaves out a card's font this build doesn't have, and keeps the card", () => {
		const read = readInfoTokenSet({
			...set,
			cards: [
				{ id: 'sure', text: 'Are you sure?', group: 'info', font: 'https://example.com/font.woff2' }
			]
		});
		expect(read.ok && read.set.cards[0]).toEqual({
			id: 'sure',
			text: 'Are you sure?',
			source: 'custom',
			group: 'info'
		});
	});

	it('routes only files that say they are sets', () => {
		expect(isInfoTokenSetFile(set)).toBe(true);
		expect(isInfoTokenSetFile({ ...set, kind: 'art-pack' })).toBe(false);
		expect(isInfoTokenSetFile([set])).toBe(false);
	});

	it('names the first problem of a set it cannot use', () => {
		const problem = (file: unknown) => {
			const read = readInfoTokenSet(file);
			return read.ok ? undefined : [read.problem, read.where];
		};
		expect(problem({ ...set, format: 2 })).toEqual(['other-format', undefined]);
		expect(problem({ ...set, id: 'Has Spaces' })).toEqual(['no-id', undefined]);
		expect(problem({ ...set, name: ' ' })).toEqual(['no-name', undefined]);
		expect(problem({ ...set, game: undefined })).toEqual(['no-game', undefined]);
		expect(problem({ ...set, author: 'x'.repeat(61) })).toEqual(['too-long', 'author']);
		expect(problem({ ...set, cards: [] })).toEqual(['no-cards', undefined]);
		const many = Array.from({ length: MAX_SET_CARDS + 1 }, (_, i) => ({
			id: `c${i}`,
			text: 'Card',
			group: 'info'
		}));
		expect(problem({ ...set, cards: many })).toEqual(['too-many', undefined]);
		// Every card is in a section, with an id of its own and some words.
		expect(problem({ ...set, cards: [{ id: 'a', text: 'A' }] })).toEqual(['bad-card', '1']);
		const twice = [set.cards[0], set.cards[0]];
		expect(problem({ ...set, cards: twice })).toEqual(['bad-card', '2']);
		const blank = [{ id: 'a', text: ' ', group: 'info' }];
		expect(problem({ ...set, cards: blank })).toEqual(['bad-card', '1']);
	});

	it('keeps only words and what a card asks for, never anything else', () => {
		const odd = { ...set, cards: [{ ...set.cards[0], run: 'alert(1)', onShow: 'x' }] };
		const read = readInfoTokenSet(odd);
		expect(read.ok && Object.keys(read.set.cards[0] ?? {}).sort()).toEqual([
			'font',
			'group',
			'id',
			'source',
			'text'
		]);
	});

	it("gives the app's own cards to the main game, and to a game whose characters show them", () => {
		const file = lastOrders as unknown as GameFile;
		setLibraryGames(() => [
			{ ruleset: gameFileRuleset(file), characters: file.characters ?? [], scripts: [] },
			{ ruleset: WEREWOLF, characters: WEREWOLF_FILE.characters ?? [], scripts: [] }
		]);
		expect(builtInInfoTokens('botc')).toBe(STANDARD_INFO_TOKENS);
		const own = builtInInfoTokens(file.id);
		// In its own words, without the cards of characters it doesn't have.
		expect(own.map((card) => card.text)).toContain('This is the Beast');
		expect(own.filter((card) => card.characterId)).toEqual([]);
		expect(own.map((card) => card.id)).toContain('you-are');
		expect(builtInInfoTokens(WEREWOLF.id)).toEqual([]);
		expect(builtInInfoTokens('no-such-game')).toEqual([]);
	});

	it("makes a Storyteller's own cards a set, listing a card with no section under Info", () => {
		const own = setOfOwnCards('botc', 'Your cards', [
			{ id: 'mine', text: 'You smell smoke', source: 'custom' },
			{ id: 'ask', text: 'Who?', source: 'custom', group: 'questions' }
		]);
		expect(own).toMatchObject({ id: 'own-botc', name: 'Your cards', game: 'botc' });
		expect(own.cards.map((c) => c.group)).toEqual(['info', 'questions']);
		expect(readInfoTokenSet(infoTokenSetFile(own)).ok).toBe(true);
	});
});
