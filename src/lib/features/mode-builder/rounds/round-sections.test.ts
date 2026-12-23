import { describe, expect, it } from 'vitest';
import { ASK_GUIDE, BLUFF_GUIDE, PLACE_GUIDE, QUICK_GUIDE } from '#lib/core/modes/format-guide.ts';
import { ASK_GAMES } from '#lib/core/word-games/ask-rules.ts';
import { BLUFF_GAMES } from '#lib/core/word-games/bluff-rules.ts';
import { PLACE_GAMES } from '#lib/core/word-games/place-rules.ts';
import { QUICK_GAMES } from '#lib/core/word-games/quick-rules.ts';
import { roundGame } from './round-games.ts';
import { roundOf } from './round-screens.ts';
import { ROUND, sectionOf } from './round-sections.ts';

const KINDS = [
	['ask', ASK_GUIDE, ASK_GAMES],
	['place', PLACE_GUIDE, PLACE_GAMES],
	['quick', QUICK_GUIDE, QUICK_GAMES],
	['bluff', BLUFF_GUIDE, BLUFF_GAMES]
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
		expect(paths.filter((path) => !sectionOf(path))).toEqual([]);
		// Who plays is set above the screens.
		const onScreens = paths.filter(
			(path) => sectionOf(path) === ROUND && !path.startsWith('game.setup')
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
