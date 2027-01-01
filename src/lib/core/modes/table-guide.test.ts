/** The guides to writing a game the app runs itself say everything a file of one may hold. */
import {
	BEFORE_SUNUP,
	CROOKED_COUNCIL,
	CROSSED_WIRES,
	DRY_COUNTY,
	FOOLS_GOLD,
	HEARTS,
	IMPOSTER,
	LEADING_QUESTION,
	MOONWORD,
	OUT_OF_PLACE,
	PIE_THIEF,
	SKETCHY_CHARACTER,
	TWO_CABINS,
	UNDER_YOUR_HAT
} from '#lib/core/testing/games/game-files.test-support.ts';
import { describe, expect, it } from 'vitest';
import { ELECTION_EXAMPLE, ELECTION_GUIDE } from './election-guide.ts';
import type { GuideObject } from './guide-objects.ts';
import { WORD_EXAMPLE, WORD_GUIDE } from './word-guide.ts';
import { ASK_EXAMPLE, ASK_GUIDE } from './ask-guide.ts';
import { PLACE_EXAMPLE, PLACE_GUIDE } from './place-guide.ts';
import { BLUFF_EXAMPLE, BLUFF_GUIDE } from './bluff-guide.ts';
import { QUICK_EXAMPLE, QUICK_GUIDE } from './quick-guide.ts';
import { TRICK_EXAMPLE, TRICK_GUIDE } from './trick-guide.ts';
import { ROOMS_EXAMPLE, ROOMS_GUIDE } from './rooms-guide.ts';
import { NIGHT_EXAMPLE, NIGHT_GUIDE } from './night-guide.ts';
import { parseTableGame } from './validate.ts';

/** Every field a file sets that its object's table doesn't list. */
function unlisted(guide: GuideObject[], value: unknown, path: string, byKey = false): string[] {
	if (Array.isArray(value)) return value.flatMap((v) => unlisted(guide, v, path, byKey));
	const at = guide.find((o) => o.path === path);
	if (!at || typeof value !== 'object' || value === null) return [];
	if (at.holds === 'byKey' && !byKey)
		return Object.values(value).flatMap((v) => unlisted(guide, v, path, true));
	const kind = at.kinds.find((k) => k.kind === (value as { kind?: unknown }).kind);
	const fields = [...at.fields, ...(kind ? [{ name: 'kind' }, ...kind.fields] : [])];
	return Object.entries(value).flatMap(([key, v]) =>
		fields.some((f) => f.name === key) ? unlisted(guide, v, `${path}.${key}`) : [`${path}.${key}`]
	);
}

/** What a bundled game's file says of itself, which a guide's part list leaves out. */
const HEADER = ['id', 'name', 'version', 'source', 'categories'];

interface Written {
	of: string;
	guide: GuideObject[];
	example: object;
	games: { name: string }[];
}

const GUIDES: Written[] = [
	{
		of: 'elections',
		guide: ELECTION_GUIDE,
		example: ELECTION_EXAMPLE,
		games: [CROOKED_COUNCIL, DRY_COUNTY]
	},
	{ of: 'one night', guide: NIGHT_GUIDE, example: NIGHT_EXAMPLE, games: [BEFORE_SUNUP, PIE_THIEF] },
	{
		of: 'secret words',
		guide: WORD_GUIDE,
		example: WORD_EXAMPLE,
		games: [IMPOSTER, CROSSED_WIRES, SKETCHY_CHARACTER]
	},
	{ of: 'questions', guide: ASK_GUIDE, example: ASK_EXAMPLE, games: [LEADING_QUESTION, MOONWORD] },
	{ of: 'places', guide: PLACE_GUIDE, example: PLACE_EXAMPLE, games: [OUT_OF_PLACE] },
	{ of: 'made-up answers', guide: BLUFF_GUIDE, example: BLUFF_EXAMPLE, games: [FOOLS_GOLD] },
	{ of: 'quick guessing', guide: QUICK_GUIDE, example: QUICK_EXAMPLE, games: [UNDER_YOUR_HAT] },
	{ of: 'tricks', guide: TRICK_GUIDE, example: TRICK_EXAMPLE, games: [HEARTS] },
	{ of: 'two rooms', guide: ROOMS_GUIDE, example: ROOMS_EXAMPLE, games: [TWO_CABINS] }
];

describe.each(GUIDES)('the guide to writing a game of $of', ({ guide, example, games }) => {
	it('says what every object and field means', () => {
		const silent = guide.flatMap((o) => [
			...(o.about ? [] : [o.path]),
			...[...o.fields, ...o.kinds.flatMap((k) => k.fields)]
				.filter((f) => !f.about)
				.map((f) => `${o.path}.${f.name}`)
		]);
		expect(silent).toEqual([]);
	});

	it.each(games)('lists every field $name’s file sets', (game) => {
		for (const [part, value] of Object.entries(game)) {
			if (HEADER.includes(part)) continue;
			expect(
				guide.some((o) => o.path === `game.${part}`),
				part
			).toBe(true);
			expect(unlisted(guide, value, `game.${part}`)).toEqual([]);
		}
	});

	it('has an example that Import takes', () => {
		const read = parseTableGame(example);
		expect(read.ok ? [] : read.issues).toEqual([]);
	});
});
