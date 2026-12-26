import { describe, expect, it } from 'vitest';
import {
	chosenHomebrew,
	draftRules,
	emptyDraft,
	isEmptyDraft,
	isTeensyville,
	smallScriptMode,
	metaRules,
	parseDraft
} from './draft.ts';
import { STANDARD } from '#lib/core/modes/registry.ts';
import { TEENSYVILLE } from '#lib/core/testing/game-modes/index.ts';
import { FIRST_GAME } from '#lib/core/data/games/first-game.ts';
import { addTestGames, BAR_THE_DOORS } from '#lib/core/testing/games/index.ts';

addTestGames();

describe('script builder draft', () => {
	it('reads a stored draft', () => {
		const stored = {
			version: 3,
			name: 'Mine',
			author: 'T',
			scriptVersion: '1.2',
			description: 'A **fast** script.',
			mode: 'teensyville',
			expected: { demon: 1, outsider: 6 },
			ids: ['cardcounter', 'lantern'],
			homebrew: { lantern: { id: 'lantern', team: 'outsider' } },
			credits: { lantern: { creator: 'DJ', url: 'https://botchomebrew.wiki/c/lantern' } },
			editing: 'x',
			variationOf: { name: 'Trouble Brewing', source: { kind: 'edition' }, json: [{ id: '_meta' }] }
		};
		expect(parseDraft(stored)).toEqual(stored);
	});

	// Trevor, 2026-12-22: rules inside a script.
	it('keeps the rules of a script opened on it, lines as typed', () => {
		const rule = { id: 'quiet-days', name: 'Quiet days' };
		const rules = draftRules({ name: 'x', bootlegger: ['One.', 'Two.'], specialRules: [rule] });
		expect(rules).toEqual({ rulesText: 'One.\nTwo.', specialRules: [rule] });
		const typing = { ...emptyDraft(), ...rules, rulesText: 'One.\n' };
		expect(parseDraft(typing)).toEqual(typing);
		expect(isEmptyDraft(typing)).toBe(false);
		expect(metaRules(typing)).toEqual({ bootlegger: ['One.', ''], specialRules: [rule] });
	});

	// Trevor, 2026-12-18: the builder chooses the game it is built for.
	it('keeps a game the app plays, and drops any other', () => {
		expect(parseDraft({ version: 3, ids: [], game: BAR_THE_DOORS.id }).game).toBe(BAR_THE_DOORS.id);
		expect(parseDraft({ version: 3, ids: [], game: 'chess' })).not.toHaveProperty('game');
		expect(emptyDraft(BAR_THE_DOORS.id).game).toBe(BAR_THE_DOORS.id);
		expect(emptyDraft()).not.toHaveProperty('game');
	});

	it("keeps the first game before that game's file has loaded", () => {
		expect(parseDraft(emptyDraft(FIRST_GAME.id)).game).toBe(FIRST_GAME.id);
	});

	it('keeps a game mode only when one is named', () => {
		expect(parseDraft({ version: 3, ids: [], mode: true })).not.toHaveProperty('mode');
		expect(parseDraft({ version: 3, ids: [], mode: '' })).not.toHaveProperty('mode');
	});

	it('keeps only whole expected counts, by type', () => {
		const raw = {
			version: 3,
			ids: [],
			expected: { demon: 1, minion: -1, outsider: 2.5, wolf: 2 }
		};
		expect(parseDraft(raw).expected).toEqual({ demon: 1, wolf: 2 });
		expect(parseDraft({ version: 3, ids: [], expected: { minion: 'x' } }).expected).toBeUndefined();
	});

	it('judges an opened script Teensyville by its size, and an empty one full', () => {
		expect(isTeensyville(0)).toBe(false);
		expect(isTeensyville(11)).toBe(true);
		expect(isTeensyville(22)).toBe(false);
	});

	it('starts a small script in this device’s mode for small ones, if it has one', () => {
		const small = Array.from({ length: 11 }, () => ({ type: 'townsfolk' as const }));
		const full = Array.from({ length: 22 }, () => ({ type: 'townsfolk' as const }));
		expect(smallScriptMode(small, [STANDARD, TEENSYVILLE])).toBe(TEENSYVILLE);
		expect(smallScriptMode(small, [STANDARD])).toBeUndefined();
		expect(smallScriptMode(full, [TEENSYVILLE])).toBeUndefined();
	});

	it('reads a version 2 draft, which has no variation', () => {
		expect(parseDraft({ version: 2, name: 'Two', ids: ['cardcounter'] })).toEqual({
			...emptyDraft(),
			name: 'Two',
			ids: ['cardcounter']
		});
	});

	it('drops a variation it cannot read', () => {
		const draft = parseDraft({
			version: 3,
			ids: ['cardcounter'],
			variationOf: { name: 'X', json: [] }
		});
		expect(draft.variationOf).toBeUndefined();
	});

	it('brings a version 1 draft (official characters only) up to date', () => {
		expect(parseDraft({ version: 1, name: 'Old', author: '', ids: ['cardcounter'] })).toEqual({
			...emptyDraft(),
			name: 'Old',
			ids: ['cardcounter']
		});
	});

	it('starts empty on the first game when the draft is missing, damaged or from a newer build', () => {
		const empty = emptyDraft(FIRST_GAME.id);
		expect(parseDraft(null)).toEqual(empty);
		expect(parseDraft('nonsense')).toEqual(empty);
		expect(parseDraft({ version: 4, name: 'Later', ids: ['cardcounter'] })).toEqual(empty);
	});

	it('drops ids that are not text, repeats, and homebrew that is not an object', () => {
		const draft = parseDraft({
			version: 2,
			ids: ['cardcounter', 3, 'cardcounter'],
			homebrew: { x: 'no' }
		});
		expect(draft.ids).toEqual(['cardcounter']);
		expect(draft.homebrew).toEqual({});
	});

	it('counts blank details as empty', () => {
		expect(isEmptyDraft({ ...emptyDraft(), name: '  ' })).toBe(true);
		expect(isEmptyDraft({ ...emptyDraft(), ids: ['cardcounter'] })).toBe(false);
		expect(isEmptyDraft({ ...emptyDraft(), scriptVersion: '2' })).toBe(false);
		expect(isEmptyDraft({ ...emptyDraft(), description: 'Mine' })).toBe(false);
	});

	it('keeps homebrew definitions only for chosen characters', () => {
		const draft = {
			...emptyDraft(),
			ids: ['a'],
			homebrew: { a: { id: 'a' }, b: { id: 'b' } }
		};
		expect(chosenHomebrew(draft)).toEqual({ a: { id: 'a' } });
	});
});
