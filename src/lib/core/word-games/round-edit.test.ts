import {
	goldRules,
	placeRules,
	quickRules
} from '#lib/core/testing/games/game-files.test-support.ts';
import { describe, expect, it } from 'vitest';
import { readBluffParts, type BluffParts } from '#lib/core/data/ruleset/read-bluff.ts';
import { readPlaceParts, type PlaceParts } from '#lib/core/data/ruleset/read-place.ts';
import { readQuickParts } from '#lib/core/data/ruleset/read-quick.ts';
import { Issues } from '#lib/core/data/validate.ts';
import { bluffDraft, withKind, withSmall, withTurns } from './bluff-edit.ts';
import {
	canRemovePlace,
	placeDraft,
	placeTeamUsed,
	withLastAccusations,
	withNewPlace,
	withoutPlace,
	withPlaceName,
	withPlaceRoles,
	withStraightBack
} from './place-edit.ts';
import { quickDraft, withQuickList } from './quick-edit.ts';

type Read = (raw: unknown, path: string, issues: Issues) => unknown;
function problems(read: Read, game: object): readonly string[] {
	const issues = new Issues();
	read(game, '', issues);
	return issues.list;
}

describe('a draft', () => {
	const KINDS = [
		['out-of-place', placeRules, placeDraft, readPlaceParts] as const,
		['under-your-hat', quickRules, quickDraft, readQuickParts] as const,
		['fools-gold', goldRules, bluffDraft, readBluffParts] as const
	];
	it.each(KINDS)('reads %s whole', (_, rules, draft, read) => {
		const game = draft(rules());
		expect(problems(read, game)).toEqual([]);
		expect(draft(game)).toEqual(game);
		expect(draft(undefined).setup).toBeDefined();
	});
});

describe('places', () => {
	const places = placeDraft(placeRules());
	const reads = (game: PlaceParts) => problems(readPlaceParts, game);

	it('are added by name, once each, and named', () => {
		const game = withNewPlace(places, 'Moon base');
		expect(game.places.at(-1)).toEqual({ name: 'Moon base' });
		expect(withNewPlace(game, ' moon BASE')).toBe(game);
		const at = game.places.length - 1;
		expect(withPlaceName(game, at, 'Mars').places[at]).toEqual({ name: 'Mars' });
		expect(reads(game)).toEqual([]);
	});

	it('hold who may be there, or no one in particular', () => {
		const game = withPlaceRoles(places, 0, ['Cook']);
		expect(game.places[0]!.roles).toEqual(['Cook']);
		expect(withPlaceRoles(game, 0, []).places[0]).not.toHaveProperty('roles');
		expect(reads(withPlaceRoles(game, 0, []))).toEqual([]);
	});

	it('are never fewer than two', () => {
		const two = { ...places, places: places.places.slice(0, 2) };
		expect(canRemovePlace(two)).toBe(false);
		expect(canRemovePlace(places)).toBe(true);
		expect(withoutPlace(places, 0).places).toEqual(places.places.slice(1));
	});

	it('leave a switch out when it is off', () => {
		expect(withStraightBack(places, true).questions.straightBack).toBe(true);
		expect(withStraightBack(places, false).questions).not.toHaveProperty('straightBack');
		expect(withLastAccusations(places, false).accusations).not.toHaveProperty('last');
		expect(withLastAccusations(places, true).accusations.last).toBe(true);
		expect(placeTeamUsed(places, places.types[0]!.alignment)).toBe(true);
		expect(placeTeamUsed(places, 'other')).toBe(false);
	});
});

describe('quick guessing', () => {
	it('starts with a word list, or the last one chosen', () => {
		const game = withQuickList(quickDraft(quickRules()), 'food');
		expect(game.words.list).toBe('food');
		expect(withQuickList(game, undefined).words).toEqual({});
	});
});

describe('made-up answers', () => {
	const gold = bluffDraft(goldRules());
	const reads = (game: BluffParts) => problems(readBluffParts, game);

	it('start with no more turns than the most', () => {
		const game = withTurns(withTurns(gold, { first: 3 }), { most: 1 });
		expect(game.turns).toMatchObject({ most: 1, first: 1, small: { first: 1 } });
		expect(reads(game)).toEqual([]);
	});

	it('start with a number of their own at a small table, or don’t', () => {
		const none = withSmall(gold, { upTo: 0 });
		expect(none.turns).not.toHaveProperty('small');
		expect(withTurns(none, { most: 2 }).turns).not.toHaveProperty('small');
		const small = withSmall(none, { upTo: 6 });
		expect(small.turns.small).toEqual({ upTo: 6, first: 1 });
		expect(reads(small)).toEqual([]);
	});

	it('ask one kind of question, or every kind', () => {
		expect(withKind(gold, 'music').answers.kind).toBe('music');
		expect(withKind(gold, undefined)).toEqual(gold);
	});
});
