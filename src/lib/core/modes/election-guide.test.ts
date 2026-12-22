/** The guide to writing a game of elections says everything a file of one may hold. */
import { describe, expect, it } from 'vitest';
import avalon from '#lib/core/data/ruleset/avalon.json' with { type: 'json' };
import secretHitler from '#lib/core/data/ruleset/secret-hitler.json' with { type: 'json' };
import { ELECTION_EXAMPLE, ELECTION_GUIDE } from './election-guide.ts';
import { parseElection } from './validate.ts';

const objectAt = new Map(ELECTION_GUIDE.map((o) => [o.path, o]));

/** Every field a file sets that its object's table doesn't list. */
function unlisted(value: unknown, path: string): string[] {
	if (Array.isArray(value)) return value.flatMap((v) => unlisted(v, path));
	const at = objectAt.get(path);
	if (!at || typeof value !== 'object' || value === null) return [];
	return Object.entries(value).flatMap(([key, v]) =>
		at.fields.some((f) => f.name === key) ? unlisted(v, `${path}.${key}`) : [`${path}.${key}`]
	);
}

describe('the guide to writing a game of elections', () => {
	it('says what every object and field means', () => {
		const silent = ELECTION_GUIDE.flatMap((o) => [
			...(o.about ? [] : [o.path]),
			...o.fields.filter((f) => !f.about).map((f) => `${o.path}.${f.name}`)
		]);
		expect(silent).toEqual([]);
	});

	it.each([avalon, secretHitler])('lists every field $name’s file sets', (game) => {
		const { alignments, types, setup, election } = game;
		for (const [part, value] of Object.entries({ alignments, types, setup, election })) {
			expect(objectAt.has(`game.${part}`), part).toBe(true);
			expect(unlisted(value, `game.${part}`)).toEqual([]);
		}
	});

	it('has an example that Import takes', () => {
		const read = parseElection(ELECTION_EXAMPLE);
		expect(read.ok ? [] : read.issues).toEqual([]);
	});
});
