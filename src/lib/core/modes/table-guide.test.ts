/** The guides to writing a game the app runs itself say everything a file of one may hold. */
import { describe, expect, it } from 'vitest';
import dryCounty from '#lib/core/data/ruleset/dry-county.json' with { type: 'json' };
import cheeseThief from '#lib/core/data/ruleset/cheese-thief.json' with { type: 'json' };
import oneNight from '#lib/core/data/ruleset/one-night.json' with { type: 'json' };
import crookedCouncil from '#lib/core/data/ruleset/crooked-council.json' with { type: 'json' };
import { ELECTION_EXAMPLE, ELECTION_GUIDE } from './election-guide.ts';
import type { GuideObject } from './guide-objects.ts';
import fakeArtist from '#lib/core/data/ruleset/fake-artist.json' with { type: 'json' };
import imposter from '#lib/core/data/ruleset/imposter.json' with { type: 'json' };
import crossedWires from '#lib/core/data/ruleset/crossed-wires.json' with { type: 'json' };
import { WORD_EXAMPLE, WORD_GUIDE } from './word-guide.ts';
import { ASK_EXAMPLE, ASK_GUIDE } from './ask-guide.ts';
import { PLACE_EXAMPLE, PLACE_GUIDE } from './place-guide.ts';
import { BLUFF_EXAMPLE, BLUFF_GUIDE } from './bluff-guide.ts';
import { QUICK_EXAMPLE, QUICK_GUIDE } from './quick-guide.ts';
import { ROOMS_EXAMPLE, ROOMS_GUIDE } from './rooms-guide.ts';
import twoRooms from '#lib/core/data/ruleset/two-rooms.json' with { type: 'json' };
import headsUp from '#lib/core/data/ruleset/heads-up.json' with { type: 'json' };
import foolsGold from '#lib/core/data/ruleset/fools-gold.json' with { type: 'json' };
import spyfall from '#lib/core/data/ruleset/spyfall.json' with { type: 'json' };
import insider from '#lib/core/data/ruleset/insider.json' with { type: 'json' };
import werewords from '#lib/core/data/ruleset/werewords.json' with { type: 'json' };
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
		games: [crookedCouncil, dryCounty]
	},
	{ of: 'one night', guide: NIGHT_GUIDE, example: NIGHT_EXAMPLE, games: [oneNight, cheeseThief] },
	{
		of: 'secret words',
		guide: WORD_GUIDE,
		example: WORD_EXAMPLE,
		games: [imposter, crossedWires, fakeArtist]
	},
	{ of: 'questions', guide: ASK_GUIDE, example: ASK_EXAMPLE, games: [insider, werewords] },
	{ of: 'places', guide: PLACE_GUIDE, example: PLACE_EXAMPLE, games: [spyfall] },
	{ of: 'made-up answers', guide: BLUFF_GUIDE, example: BLUFF_EXAMPLE, games: [foolsGold] },
	{ of: 'quick guessing', guide: QUICK_GUIDE, example: QUICK_EXAMPLE, games: [headsUp] },
	{ of: 'two rooms', guide: ROOMS_GUIDE, example: ROOMS_EXAMPLE, games: [twoRooms] }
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
