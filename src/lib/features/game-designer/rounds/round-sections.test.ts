import {
	askRules,
	goldRules,
	heartsRules,
	placeRules,
	quickRules,
	roomsRules
} from '#lib/core/testing/games/game-files.test-support.ts';
import { describe, expect, it } from 'vitest';
import {
	ASK_GUIDE,
	BLUFF_GUIDE,
	PLACE_GUIDE,
	QUICK_GUIDE,
	ROOMS_GUIDE,
	TRICK_GUIDE
} from '#lib/core/modes/format-guide.ts';
import { roundGame } from './round-games.ts';
import { roundOf } from './round-screens.ts';
import { ROUND, sectionOf } from './round-sections.ts';

const KINDS = [
	['ask', ASK_GUIDE, [askRules('leading-question'), askRules('moonword')]],
	['place', PLACE_GUIDE, [placeRules()]],
	['quick', QUICK_GUIDE, [quickRules()]],
	['bluff', BLUFF_GUIDE, [goldRules()]],
	['trick', TRICK_GUIDE, [heartsRules()]],
	['rooms', ROOMS_GUIDE, [roomsRules()]]
] as const;

describe('sectionOf', () => {
	it('puts each problem in the section that shows its setting', () => {
		expect(sectionOf('game.alignments[0].winLine')).toBe('game.alignments');
		expect(sectionOf('game.types[1].many')).toBe('game.types');
		expect(sectionOf('game.places[3].roles[0]')).toBe('game.places');
		expect(sectionOf('game.questions.seconds')).toBe(ROUND);
	});

	it('puts what a card shows on the round', () => {
		expect(sectionOf('game.types')).toBe(ROUND);
		expect(sectionOf('game.types[0].card')).toBe(ROUND);
		expect(sectionOf('game.alignments[1].informed')).toBe(ROUND);
	});

	it('keeps the cards of a game of two rooms in their own section', () => {
		expect(sectionOf('game.types', 'rooms')).toBe('game.types');
		expect(sectionOf('game.rooms.plans[0].seconds[2]', 'rooms')).toBe(ROUND);
	});

	it('keeps the cards, round cards and powers of a game of tricks in theirs', () => {
		expect(sectionOf('game.deck.suits[0].icon', 'trick')).toBe('game.deck');
		expect(sectionOf('game.twists[2].play.trump', 'trick')).toBe('game.twists');
		expect(sectionOf('game.powers.cards', 'trick')).toBe('game.powers');
		expect(sectionOf('game.play.trump', 'trick')).toBe(ROUND);
	});

	it('leaves the file’s own details to Details', () => {
		expect(sectionOf('name')).toBeUndefined();
	});
});

describe.each(KINDS)('a game of kind %s', (kind, guide, games) => {
	const { screens, winPart } = roundOf(roundGame(kind, games[0]));

	it('has a section for every object of the format, and a screen for each on the round', () => {
		const paths = guide
			.map((o) => o.path)
			.filter((path) => path !== 'game' && path.startsWith('game'));
		expect(paths.filter((path) => !sectionOf(path, kind))).toEqual([]);
		// Who plays is set above the screens.
		const onScreens = paths.filter(
			(path) => sectionOf(path, kind) === ROUND && !path.startsWith('game.setup')
		);
		expect(onScreens.filter((path) => !screens.some((s) => s.holds.test(path)))).toEqual([]);
	});

	it('says how it is won, on one of its screens or its teams', () => {
		for (const game of games) {
			const { wins } = roundOf(roundGame(kind, game));
			expect(wins.length).toBeGreaterThan(0);
			expect(wins.every(({ name, line }) => name && line)).toBe(true);
		}
		expect(['alignments', ...screens.map((s) => s.id)]).toContain(winPart);
	});
});

describe('the rounds of a game of two rooms', () => {
	const shown = roundGame('rooms', roomsRules(), { chosen: 11 });
	const holding = (path: string) => roundOf(shown).screens.filter((s) => s.holds.test(path));
	const ids = (path: string) => holding(path).map(({ id }) => id);

	it('are each a screen, with how many go over at the table shown', () => {
		const { screens } = roundOf(shown);
		expect(screens.map(({ id }) => id)).toEqual(['round-0', 'round-1', 'round-2', 'end']);
		expect(screens.map(({ rooms }) => rooms)).toEqual([
			{ over: 2 },
			{ over: 1 },
			{ over: 1 },
			{ meet: ['dynamiter', 'mayor'] }
		]);
	});

	it('hold one round’s settings each, and the first those of them all', () => {
		expect(ids('game.rooms.plans[1].seconds[2]')).toEqual(['round-2']);
		expect(ids('game.rooms.plans[0].hostages[1].each[1]')).toEqual(['round-1']);
		expect(ids('game.rooms.plans[0].hostages[1].from')).toEqual(['round-0']);
		expect(ids('game.rooms.plans')).toEqual(['round-0']);
		expect(ids('game.rooms.meet.seek')).toEqual(['end']);
	});
});
