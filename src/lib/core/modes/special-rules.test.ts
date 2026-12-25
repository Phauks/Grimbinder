/**
 * Special rules: a game mode plus rules that stack (Trevor, 2026-10-18, "Yes, split";
 * /mnt/project-files/world-cup-rules/format-design.md). The library rules come from the Script
 * World Cup 2025 pages they cite (https://beardytas.com/garden-of-djinn/).
 */
import { describe, expect, it } from 'vitest';
import { testGameData } from '#lib/core/testing/game-data.ts';
import { analyseSetup } from '#lib/core/rules/setup/setup.ts';
import { canDuplicate, type AnyDuplicates } from '#lib/core/rules/setup/bag-characters.ts';
import { combineRules } from './combine.ts';
import { STANDARD } from './registry.ts';
import { ALL_MODES, modeById } from '#lib/core/testing/game-modes/index.ts';
import { SPECIAL_RULES } from '#lib/core/testing/special-rules/index.ts';
import { bootleggerWithRules } from '#lib/core/data/script-rules.ts';
import { setupModifierFor } from '#lib/core/rules/setup/setup-modifiers.ts';
import { SPECIAL_RULE_FORMAT, type SpecialRule } from './types.ts';
import { parseGameMode, parseModeOrRule, parseSpecialRule } from './validate.ts';
import { fileKind, wholeGamePartsOf } from './file-kind.ts';

const known = new Set(testGameData().characters.map((c) => c.id));

/** The count changes a script's House Brew lines make, as setup reads them. */
const bootlegger = testGameData().characters.find((c) => c.id === 'housebrew')!;
const linesChange = (lines: readonly string[]) =>
	setupModifierFor(bootleggerWithRules(bootlegger, { name: 'Any', bootlegger: [...lines] }))?.ops;

const rule = (id: string, setup: SpecialRule['setup'], extra: Partial<SpecialRule> = {}) =>
	({
		kind: 'special-rule',
		format: SPECIAL_RULE_FORMAT,
		id,
		name: id,
		games: [{ id: 'botc', version: 1 }],
		sources: [{ title: 'Rules', url: 'https://example.com/' }],
		setup,
		...extra
	}) satisfies SpecialRule;

describe('reading a special rule file', () => {
	it('accepts every library rule', () => {
		for (const r of SPECIAL_RULES)
			expect(parseSpecialRule(r, known), r.id).toEqual({ ok: true, rule: r });
	});

	it('gives every library rule words for the picker (Trevor, 2026-10-19), and says them once', () => {
		const missing = SPECIAL_RULES.filter(
			(rule) => !rule.about?.trim() === !rule.setup.text?.length
		).map((rule) => rule.id);
		expect(missing).toEqual([]);
	});

	// Trevor, 2026-10-19: "If there are no restricted characters ... shouldn't it be standard?"
	// A part that changes nothing is left out, so Inspect shows it as Standard.
	it('sets no part of a library rule or mode to nothing', () => {
		const empty = (value: unknown): boolean =>
			Array.isArray(value)
				? value.length === 0
				: typeof value === 'object' &&
					value !== null &&
					Object.values(value).length > 0 &&
					Object.values(value).every((v) => Array.isArray(v) && v.length === 0);
		const found = [...SPECIAL_RULES, ...ALL_MODES].flatMap((m) =>
			Object.entries(m.setup)
				.filter(([, value]) => empty(value))
				.map(([part]) => `${m.id}.${part}`)
		);
		expect(found).toEqual([]);
	});

	// Trevor, 2026-10-22: +1's "Special information characters: None" read like a default. An
	// empty list anywhere inside a part shows as "None" in Inspect, so a field with nothing in
	// it is left out instead. These two empty lists mean something and stay.
	it('leaves out every empty list inside a library rule or mode', () => {
		const meant = [
			// "Only" these characters' setup effects apply: none of them.
			'sushi-buffet.setupModifiers.characters',
			// The Storyteller picks each town's script on New game.
			'two-games-at-once.pool.scripts'
		];
		const emptyLists = (value: unknown, path: string): string[] =>
			Array.isArray(value)
				? value.length === 0
					? [path]
					: value.flatMap((v, i) => emptyLists(v, `${path}[${i}]`))
				: typeof value === 'object' && value !== null
					? Object.entries(value).flatMap(([k, v]) => emptyLists(v, `${path}.${k}`))
					: [];
		const found = [...SPECIAL_RULES, ...ALL_MODES]
			.flatMap((m) => emptyLists(m.setup, m.id))
			.filter((path) => !meant.includes(path));
		expect(found).toEqual([]);
	});

	it('refuses the parts only a game mode sets, saying why', () => {
		const parsed = parseSpecialRule({
			...rule('x', {}),
			setup: {
				assignment: { kind: 'bag' },
				towns: { count: 2, storytellers: 2 },
				counts: { kind: 'table' },
				betweenGames: { kind: 'campaign' },
				pool: { kind: 'all-characters' }
			}
		});
		expect(parsed.ok ? [] : parsed.issues).toEqual([
			'setup.assignment: deals the whole game, so the file is a game mode',
			'setup.towns: adds towns, so the file is a game mode',
			'setup.counts: sets up the whole game, so the file is a game mode (a rule changes counts with rules.setupModifier)',
			'setup.betweenGames: links games, so the file is a game mode',
			'setup.pool.kind: replaces the script, so the file is a game mode'
		]);
	});

	it('checks the parts only a rule has', () => {
		const parsed = parseSpecialRule(
			{
				...rule('x', {}),
				setup: {
					text: ['ok', 3],
					travellers: { inBag: -1, announced: 'no' },
					seats: { kind: 'storyteller-seat', count: 0, speaks: 'never' },
					deaths: { kind: 'public' }
				}
			},
			known
		);
		expect(parsed.ok ? [] : parsed.issues).toEqual([
			'setup.text[1]: expected string, got number',
			'setup.travellers.inBag: expected a whole number, 0 or more, got -1',
			'setup.travellers.announced: expected boolean, got string',
			'setup.seats.count: expected a whole number above 0, got 0',
			'setup.deaths: expected one of: private'
		]);
	});

	it('needs instructions only where the rule’s own text hasn’t said it (Trevor, 2026-12-25)', () => {
		const seats = { kind: 'storyteller-seat', count: 1, speaks: 'once-per-game' };
		const issues = (setup: object) => {
			const parsed = parseSpecialRule({ ...rule('x', {}), setup }, known);
			return parsed.ok ? [] : parsed.issues;
		};
		const missing = 'the Storyteller runs this section, so say what they do';
		expect(issues({ text: ['No one plays one seat.'], seats })).toEqual([]);
		expect(issues({ seats })).toEqual([`setup.seats.instructions: ${missing}`]);
		// A change with nothing in it says nothing, whatever the text says.
		expect(issues({ text: ['One change.'], ruleChanges: [{}] })).toEqual([
			`setup.ruleChanges[0].instructions: ${missing}`
		]);
	});

	// M61e: what a file does in play is a rules block, read by the character reader.
	it('reads the rules block with the character parts’ own reader', () => {
		const parsed = parseSpecialRule(
			{
				...rule('x', {}),
				rules: {
					setupModifier: { summary: '+1 Demon', ops: [{ kind: 'delta', type: 'Fabled' }] },
					nightWakes: [{ when: 'each-night', characters: ['nobody'] }],
					demonAttack: { target: 'anyone' },
					sleeps: true
				}
			},
			known
		);
		expect(parsed.ok ? [] : parsed.issues).toEqual([
			'rules.sleeps: unknown rule',
			'rules.demonAttack.target: unknown value "anyone"',
			'rules.setupModifier.ops[0].type: unknown value "Fabled"',
			'rules.nightWakes[0].characters[0]: unknown character nobody'
		]);
		const good = parseSpecialRule(
			{ ...rule('x', {}), rules: { demonAttack: { target: 'script-order' } } },
			known
		);
		expect(good.ok && good.rule.rules).toEqual({ demonAttack: { target: 'script-order' } });
	});

	it('refuses parts that are now in the rules block as unknown', () => {
		const parsed = parseSpecialRule({
			...rule('x', {}),
			setup: {
				countChanges: [],
				demonAttacks: { kind: 'script-order' },
				abilities: { kind: 'dead-keep' },
				nightSteps: [],
				nominations: []
			}
		});
		expect(parsed.ok ? [] : parsed.issues).toEqual([
			'setup.countChanges: unknown section',
			'setup.demonAttacks: unknown section',
			'setup.abilities: unknown section',
			'setup.nightSteps: unknown section',
			'setup.nominations: unknown section'
		]);
	});

	// Trevor, 2026-11-01: one format, labelled by the app from the parts a file sets.
	it('labels a file by its parts, never by the kind written in it', () => {
		for (const m of ALL_MODES.filter((m) => m.id !== STANDARD.id))
			expect(fileKind(m), m.id).toBe('game-mode');
		for (const r of SPECIAL_RULES) expect(fileKind(r), r.id).toBe('special-rule');
		const sushi = modeById('sushi-buffet')!;
		expect(parseModeOrRule(sushi)).toEqual({ ok: true, mode: sushi });
		expect(parseModeOrRule(SPECIAL_RULES[0])).toEqual({ ok: true, rule: SPECIAL_RULES[0] });
		// A rule file with no kind is still a rule, and gets the label.
		const bare: Partial<SpecialRule> = { ...SPECIAL_RULES[0] };
		delete bare.kind;
		expect(parseModeOrRule(bare)).toEqual({ ok: true, rule: SPECIAL_RULES[0] });
		// An older rule file that deals the game is a game mode; its kind is dropped.
		const dealt = { ...SPECIAL_RULES[1], setup: { assignment: { kind: 'bag' } } };
		const read = parseModeOrRule(dealt);
		expect(read.ok && 'mode' in read && read.mode.kind).toBe(undefined);
		expect(read.ok && 'mode' in read).toBe(true);
		expect(wholeGamePartsOf(dealt)).toEqual(['assignment']);
		expect(wholeGamePartsOf({ setup: { pool: { kind: 'all-characters' } } })).toEqual(['pool']);
		expect(wholeGamePartsOf({ setup: { pool: { kind: 'script-plus-hidden' } } })).toEqual([]);
	});

	it('lets a game mode set the rule parts too', () => {
		const seats = parseGameMode({
			...STANDARD,
			setup: {
				assignment: { kind: 'bag' },
				seats: { kind: 'storyteller-seat', count: 1, speaks: 'never', instructions: 'Hold it.' }
			}
		});
		expect(seats.ok).toBe(true);
		const bad = parseGameMode({
			...STANDARD,
			setup: { travellers: { inBag: -1, announced: true, instructions: 'Deal them.' } }
		});
		expect(bad.ok ? [] : bad.issues).toEqual([
			'setup.travellers.inBag: expected a whole number, 0 or more, got -1'
		]);
	});

	it('keeps rule ids apart from mode ids', () => {
		const ids = [...ALL_MODES.map((m) => m.id), ...SPECIAL_RULES.map((r) => r.id)];
		expect(new Set(ids).size).toBe(ids.length);
	});
});

describe('combining a mode with special rules', () => {
	it('joins lists in order', () => {
		const a = rule('a', {
			text: ['A.'],
			restricted: { banned: ['taxidermist'] },
			forced: { inPlay: [], ruleCharacters: ['secondballot'] }
		});
		const b = rule('b', {
			text: ['B.'],
			restricted: { banned: ['taxidermist', 'traindispatcher'] },
			forced: { inPlay: ['hexer'] }
		});
		const { setup, conflicts } = combineRules(STANDARD, [a, b]);
		expect(conflicts).toEqual([]);
		expect(setup.text).toEqual(['A.', 'B.']);
		expect(setup.restricted?.banned).toEqual(['taxidermist', 'traindispatcher']);
		expect(setup.forced).toEqual({ inPlay: ['hexer'], ruleCharacters: ['secondballot'] });
	});

	it("keeps the mode's own bans, and runs its day steps before a rule's", () => {
		const whale = modeById('whale-buffet')!;
		const step = { kind: 'spectator-vote' } as const;
		const { setup } = combineRules(whale, [
			rule('a', { restricted: { banned: ['cardcounter'] }, daySteps: [step] })
		]);
		expect(setup.restricted?.banned).toEqual([...whale.setup.restricted!.banned, 'cardcounter']);
		expect(setup.restricted?.notChoosable).toEqual(whale.setup.restricted!.notChoosable);
		expect(setup.daySteps).toEqual([step]);
	});

	it('warns when two set a single-answer part differently, and keeps the first', () => {
		const whale = modeById('whale-buffet')!;
		const { setup, conflicts } = combineRules(whale, [
			rule('a', { bluffs: { count: 3 } }),
			rule('b', { deaths: { kind: 'private' } }),
			rule('c', { deaths: { kind: 'private' } })
		]);
		expect(conflicts).toEqual([{ ids: ['whale-buffet', 'a'], part: 'bluffs' }]);
		expect(setup.bluffs).toEqual(whale.setup.bluffs);
		expect(setup.deaths).toEqual({ kind: 'private' });
	});

	it('takes whom players may message privately from a rule', () => {
		const { setup, conflicts } = combineRules(STANDARD, [
			rule('a', { privateMessages: { kind: 'neighbours' } }),
			rule('b', { privateMessages: { kind: 'anyone' } })
		]);
		expect(setup.privateMessages).toEqual({ kind: 'neighbours' });
		expect(conflicts).toEqual([{ ids: ['a', 'b'], part: 'privateMessages' }]);
		const wrong = { ...rule('c', {}), setup: { privateMessages: { kind: 'friends' } } };
		const parsed = parseSpecialRule(wrong, known);
		expect(parsed.ok ? [] : parsed.issues).toEqual([
			'setup.privateMessages: expected one of: none, neighbours, anyone',
			'setup.privateMessages.instructions: the Storyteller runs this section, so say what they do'
		]);
	});

	it("lets a rule's hidden extras add to a script, not to a mode that replaces it", () => {
		const extras = {
			kind: 'script-plus-hidden',
			extras: { townsfolk: 1 },
			announceRange: false
		} as const;
		expect(combineRules(STANDARD, [rule('a', { pool: extras })]).setup.pool).toEqual(extras);
		const whale = modeById('whale-buffet')!;
		expect(combineRules(whale, [rule('a', { pool: extras })]).conflicts).toEqual([
			{ ids: ['whale-buffet', 'a'], part: 'pool' }
		]);
	});

	it("warns about a rule's own conflicts, once, in the order chosen", () => {
		const a = rule('a', {});
		const b = rule('b', {}, { conflictsWith: { rules: ['a'], modes: ['standard'] } });
		const c = rule('c', {}, { conflictsWith: { rules: ['b'] } });
		expect(combineRules(STANDARD, [a, b, c]).conflicts).toEqual([
			{ ids: ['standard', 'b'] },
			{ ids: ['a', 'b'] },
			{ ids: ['b', 'c'] }
		]);
	});
});

// Trevor (2026-10-22): "<script> +1", the script plus exactly one off-script character.
describe('+1', () => {
	const rule = (id: string) => SPECIAL_RULES.find((r) => r.id === id)!;

	it('adds exactly one character from off the script, of any type', () => {
		expect(rule('plus-one').setup.pool).toMatchObject({
			kind: 'script-plus-hidden',
			count: { min: 1, max: 1 },
			announceRange: false
		});
	});

	it('warns when chosen with A Script of Infinite Possibilities', () => {
		const { conflicts } = combineRules(STANDARD, [
			rule('plus-one'),
			rule('infinite-possibilities')
		]);
		expect(conflicts).toEqual([{ ids: ['plus-one', 'infinite-possibilities'], part: 'pool' }]);
	});
});

// Trevor (2026-10-24): "add special rule, Duplicate Characters. There can be multiple copies
// of characters in the bag."
describe('Duplicate Characters', () => {
	const rule = SPECIAL_RULES.find((r) => r.id === 'duplicate-characters')!;
	const data = testGameData();
	const byId = (id: string) => data.characters.find((c) => c.id === id)!;

	it('lets any character but a Demon have more than one copy on a standard game', () => {
		const duplicates = combineRules(STANDARD, [rule]).setup.duplicates;
		expect(duplicates).toMatchObject({ kind: 'allowed', notTypes: ['demon'] });
		const allowed = duplicates?.kind === 'allowed' ? duplicates : undefined;
		for (const id of ['cardcounter', 'folkhero', 'apothecary']) {
			const character = byId(id);
			expect(canDuplicate(character, [character]), id).toBe(false);
			expect(canDuplicate(character, [character], allowed), id).toBe(true);
		}
		// Trevor (2026-10-24): not Demons, "since that could make a game too unwinnable".
		const outlaw = byId('outlaw');
		expect(canDuplicate(outlaw, [outlaw], allowed)).toBe(false);
		expect(canDuplicate(outlaw, [outlaw], {})).toBe(true);
	});

	it('takes the duplicate warning out of the setup check, except for a Demon', () => {
		const allowed: AnyDuplicates = { notTypes: ['demon'] };
		const codes = (ids: string[], duplicatesAllowed?: AnyDuplicates) =>
			analyseSetup({ players: 5, inPlay: ids.map(byId), duplicatesAllowed }).warnings.map(
				(w) => w.code
			);
		const chefs = ['cardcounter', 'cardcounter', 'pianoplayer', 'apothecary', 'outlaw'];
		expect(codes(chefs)).toContain('duplicate');
		expect(codes(chefs, allowed)).not.toContain('duplicate');
		expect(
			codes(['cardcounter', 'pianoplayer', 'folkhero', 'outlaw', 'outlaw'], allowed)
		).toContain('duplicate');
	});
});

// https://beardytas.com/garden-of-djinn/binary-supernovae/: one more Demon; an executed
// Demon wins it for good (game-end.test.ts).
describe('Binary Supernovae', () => {
	const supernovae = SPECIAL_RULES.find((r) => r.id === 'binary-supernovae')!;

	it("adds a Demon through its line's bracket, as the game's House Brew reads it", () => {
		expect(linesChange(supernovae.setup.text ?? [])).toEqual([
			{ kind: 'delta', type: 'demon', values: [1] }
		]);
	});

	it('ends the game on an executed Demon', () => {
		expect(supernovae.setup.winConditions?.kind).toBe('demon-executed');
	});
});

// https://beardytas.com/garden-of-djinn/the-warrens/ and
// https://beardytas.com/garden-of-djinn/the-djinns-bargain/: both happen on a nomination;
// the board offers them when one is recorded (rule-sources.test.ts).
describe.each([
	['warrens', { effect: 'evil-swap', minAlive: 5 }],
	['djinns-bargain', { effect: 'nominator-may-die' }]
])('%s', (id, onNominated) => {
	const found = SPECIAL_RULES.find((r) => r.id === id)!;

	it('acts on a nomination and changes no counts', () => {
		expect(found.rules?.onNominated).toEqual(onNominated);
		expect(found.setup.ruleChanges?.[0].instructions?.trim()).toBeTruthy();
		expect(linesChange(found.setup.text ?? [])).toEqual([]);
	});
});
