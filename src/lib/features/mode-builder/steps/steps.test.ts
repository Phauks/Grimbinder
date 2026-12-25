import { describe, expect, it } from 'vitest';
import { buildParts, cardFields } from '#lib/core/modes/builder.ts';
import { GAME_GUIDE_SECTIONS } from '#lib/core/modes/format-guide.ts';
import { en } from '#lib/i18n/messages/en.ts';
import { cardOf, guideOf, SIDES, stepsOfPart, STEPS, WINS } from './steps.ts';

describe('the steps of a game on the designer', () => {
	const cards = STEPS.flatMap((step) => step.cards as readonly string[]);
	const { any, wholeGame } = buildParts();
	const parts = [
		...GAME_GUIDE_SECTIONS.map((g) => `game.${g.part}`),
		...[...any, ...wholeGame].map((g) => `setup.${g.part}`)
	];

	it('have every part of the file once, how each side wins on a card of its own', () => {
		expect([...cards].sort()).toEqual([...parts, WINS].sort());
	});

	it('are named, and so is what each card is for', () => {
		const names = STEPS.flatMap(({ id }) => [`modes.step.${id}`, `modes.stepAbout.${id}`]);
		const abouts = parts.map((card) => `modes.partAbout.${guideOf(card).part}`);
		expect([...names, ...abouts].filter((key) => !(key in en))).toEqual([]);
	});

	it('have a control for every setting of a list’s entries', () => {
		// A list's file text would have nowhere to go: Advanced holds a part's own.
		for (const guide of cards.map(guideOf).filter((g) => g.list))
			for (const kind of [undefined, ...guide.kinds.map((k) => k.kind)])
				expect(cardFields(guide, kind).asText, guide.part).toEqual([]);
	});

	it('find the card a place in the file is on', () => {
		expect(cardOf('game.day.votes')).toBe('game.day');
		expect(cardOf('setup.daySteps[0].kind')).toBe('setup.daySteps');
		expect(cardOf('game.alignments[1].win[0]')).toBe(WINS);
		expect(cardOf('game.alignments[1].name')).toBe(SIDES);
		// How it plays names the part where a team wins.
		expect(cardOf('game.alignments')).toBe(WINS);
		expect(cardOf('name')).toBeUndefined();
		const ids = (part: string, own?: unknown, game?: unknown) =>
			stepsOfPart(part, own, game).map((step) => step?.id);
		expect(ids('winConditions')).toEqual(['winning']);
		expect(ids('game.death')).toEqual(['deaths']);
		const side = { id: 'wolves', name: 'Wolves', win: [{ matchesOthers: true }] };
		expect(ids(SIDES, [{ ...side, win: [{ aliveAtMost: 3 }] }], [side])).toEqual(['winning']);
		expect(ids(SIDES, [{ ...side, name: 'Pack' }], [side])).toEqual(['teams']);
		expect(ids(SIDES, [side], [side])).toEqual(['teams', 'winning']);
	});
});
