import { describe, expect, it } from 'vitest';
import { readBluffParts, type BluffParts } from '#lib/core/data/ruleset/read-bluff.ts';
import { readPlaceParts, type PlaceParts } from '#lib/core/data/ruleset/read-place.ts';
import { readQuickParts } from '#lib/core/data/ruleset/read-quick.ts';
import { Issues } from '#lib/core/data/validate.ts';
import { bluffDraft, bluffStart, withKind, withSmall, withTurns } from './bluff-edit.ts';
import { BLUFF_GAMES } from './bluff-rules.ts';
import {
	canRemovePlace,
	placeDraft,
	placeStart,
	placeTeamUsed,
	withLastAccusations,
	withNewPlace,
	withoutPlace,
	withPlaceName,
	withPlaceRoles,
	withStraightBack
} from './place-edit.ts';
import { PLACE_GAMES } from './place-rules.ts';
import { quickDraft, quickStart, withQuickList } from './quick-edit.ts';
import { QUICK_GAMES } from './quick-rules.ts';

type Read = (raw: unknown, path: string, issues: Issues) => unknown;
function problems(read: Read, game: object): readonly string[] {
	const issues = new Issues();
	read(game, '', issues);
	return issues.list;
}

describe('a draft', () => {
	const KINDS = [
		...PLACE_GAMES.map(({ id }) => [id, placeStart, placeDraft, readPlaceParts] as const),
		...QUICK_GAMES.map(({ id }) => [id, quickStart, quickDraft, readQuickParts] as const),
		...BLUFF_GAMES.map(({ id }) => [id, bluffStart, bluffDraft, readBluffParts] as const)
	];
	it.each(KINDS)('starts from %s, whole', (id, start, draft, read) => {
		const game = start(id);
		expect(problems(read, game)).toEqual([]);
		expect(draft(game)).toEqual(game);
		// Another kind's game starts as the first of this one.
		expect(start('botc')).toEqual(start(id));
		expect(draft(undefined).setup).toBeDefined();
	});
});

describe('places', () => {
	const spyfall = placeStart('spyfall');
	const reads = (game: PlaceParts) => problems(readPlaceParts, game);

	it('are added by name, once each, and named', () => {
		const game = withNewPlace(spyfall, 'Moon base');
		expect(game.places.at(-1)).toEqual({ name: 'Moon base' });
		expect(withNewPlace(game, ' moon BASE')).toBe(game);
		const at = game.places.length - 1;
		expect(withPlaceName(game, at, 'Mars').places[at]).toEqual({ name: 'Mars' });
		expect(reads(game)).toEqual([]);
	});

	it('hold who may be there, or no one in particular', () => {
		const game = withPlaceRoles(spyfall, 0, ['Cook']);
		expect(game.places[0]!.roles).toEqual(['Cook']);
		expect(withPlaceRoles(game, 0, []).places[0]).not.toHaveProperty('roles');
		expect(reads(withPlaceRoles(game, 0, []))).toEqual([]);
	});

	it('are never fewer than two', () => {
		const two = { ...spyfall, places: spyfall.places.slice(0, 2) };
		expect(canRemovePlace(two)).toBe(false);
		expect(canRemovePlace(spyfall)).toBe(true);
		expect(withoutPlace(spyfall, 0).places).toEqual(spyfall.places.slice(1));
	});

	it('leave a switch out when it is off', () => {
		expect(withStraightBack(spyfall, true).questions.straightBack).toBe(true);
		expect(withStraightBack(spyfall, false).questions).not.toHaveProperty('straightBack');
		expect(withLastAccusations(spyfall, false).accusations).not.toHaveProperty('last');
		expect(withLastAccusations(spyfall, true).accusations.last).toBe(true);
		expect(placeTeamUsed(spyfall, spyfall.types[0]!.alignment)).toBe(true);
		expect(placeTeamUsed(spyfall, 'other')).toBe(false);
	});
});

describe('quick guessing', () => {
	it('starts with a word list, or the last one chosen', () => {
		const game = withQuickList(quickStart('heads-up'), 'food');
		expect(game.words.list).toBe('food');
		expect(withQuickList(game, undefined).words).toEqual({});
	});
});

describe('made-up answers', () => {
	const fishy = bluffStart('sounds-fishy');
	const reads = (game: BluffParts) => problems(readBluffParts, game);

	it('start with no more turns than the most', () => {
		const game = withTurns(withTurns(fishy, { first: 3 }), { most: 1 });
		expect(game.turns).toMatchObject({ most: 1, first: 1, small: { first: 1 } });
		expect(reads(game)).toEqual([]);
	});

	it('start with a number of their own at a small table, or don’t', () => {
		const none = withSmall(fishy, { upTo: 0 });
		expect(none.turns).not.toHaveProperty('small');
		expect(withTurns(none, { most: 2 }).turns).not.toHaveProperty('small');
		const small = withSmall(none, { upTo: 6 });
		expect(small.turns.small).toEqual({ upTo: 6, first: 1 });
		expect(reads(small)).toEqual([]);
	});

	it('ask one kind of question, or every kind', () => {
		expect(withKind(fishy, 'music').answers.kind).toBe('music');
		expect(withKind(fishy, undefined)).toEqual(fishy);
	});
});
