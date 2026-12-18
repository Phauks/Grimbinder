import { describe, expect, it } from 'vitest';
import type { Character, Jinx } from '../src/lib/core/data/types.ts';
import {
	checkCoverage,
	citesPage,
	engineGaps,
	gapCounts,
	renderCharacterTests,
	renderGapList,
	renderJinxTest,
	wikiUrl,
	type CoverageInput
} from './lib/rules-tests.ts';

const character = (id: string, name: string, type: Character['type'] = 'townsfolk'): Character => ({
	id,
	name,
	type,
	edition: 'tb',
	ability: '',
	setup: false,
	reminders: [],
	remindersGlobal: [],
	special: []
});

const chef = character('chef', 'Chef');
const monsta = character('lilmonsta', "Lil' Monsta", 'demon');
const advocate = character('devilsadvocate', "Devil's Advocate", 'minion');
const jinx: Jinx = { characters: ['lilmonsta', 'devilsadvocate'], reason: 'A rule.' };

const written = (name: string, source: string, more: object = {}) => ({
	name,
	source,
	steps: [],
	...more
});

/** A fully covered fixture: each character tested, the jinx tested in the Lil' Monsta's file. */
function covered(): CoverageInput {
	const files = {
		chef: { tests: [written('Example 1', `${wikiUrl('Chef')}#Examples`)] },
		lilmonsta: {
			tests: [
				written('Example 1', wikiUrl("Lil' Monsta")),
				written("Devil's Advocate jinx: a", 'x', { jinx: 'devilsadvocate' })
			]
		},
		devilsadvocate: { tests: [written('Example 1', wikiUrl("Devil's Advocate"))] }
	};
	return {
		characters: [chef, monsta, advocate],
		jinxes: [jinx],
		itemTests: new Map(Object.entries(files).map(([id, f]) => [id, JSON.stringify(f)]))
	};
}

function withFile(input: CoverageInput, id: string, file: unknown): CoverageInput {
	const itemTests = new Map(input.itemTests);
	if (file === undefined) itemTests.delete(id);
	else itemTests.set(id, JSON.stringify(file));
	return { ...input, itemTests };
}

describe('wiki URLs', () => {
	it('use the character name with underscores, percent-encoding apostrophes', () => {
		expect(wikiUrl('Fang Gu')).toBe('https://wiki.bloodontheclocktower.com/Fang_Gu');
		expect(wikiUrl("Lil' Monsta")).toBe('https://wiki.bloodontheclocktower.com/Lil%27_Monsta');
		expect(wikiUrl('Al-Hadikhia')).toBe('https://wiki.bloodontheclocktower.com/Al-Hadikhia');
		expect(wikiUrl('Sects & Violets')).toBe(
			'https://wiki.bloodontheclocktower.com/Sects_%26_Violets'
		);
	});

	it('accept a citation with a literal apostrophe too', () => {
		expect(citesPage("https://wiki.bloodontheclocktower.com/Lil'_Monsta", "Lil' Monsta")).toBe(
			true
		);
		expect(citesPage('https://wiki.bloodontheclocktower.com/Lil_Monsta', "Lil' Monsta")).toBe(
			false
		);
	});
});

describe('engineGaps', () => {
	const json = JSON.stringify({
		tests: [
			{ name: 'Example 1: a', waits: 'M15k: the step has no wake condition yet.' },
			{ name: 'Example 2: b' },
			{ name: 'Example 3: c', waits: 'M9 a vote tally' },
			{ name: 'Example 4: d', waits: 'no plan named.' }
		]
	});

	it('reads each waiting test with the plan ID and what it needs', () => {
		expect(engineGaps(json)).toEqual([
			{ title: 'Example 1: a', gap: 'M15k', needs: 'the step has no wake condition yet.' },
			{ title: 'Example 3: c', gap: 'M9', needs: 'a vote tally' },
			{ title: 'Example 4: d', gap: undefined, needs: 'no plan named.' }
		]);
	});

	it('counts and lists them by plan ID, untagged last', () => {
		expect(gapCounts([json])).toBe('M9 1, M15k 1, no plan ID yet 1');
		expect(renderGapList(new Map([['chef', json]]))).toBe(
			[
				'## M9 (1)',
				'- chef: Example 3: c. a vote tally',
				'',
				'## M15k (1)',
				'- chef: Example 1: a. the step has no wake condition yet.',
				'',
				'## no plan ID yet (1)',
				'- chef: Example 4: d. no plan named.'
			].join('\n')
		);
	});
});

describe('checkCoverage', () => {
	it('passes a fully covered fixture', () => {
		const report = checkCoverage(covered());
		expect(report.problems).toEqual([]);
		expect(report).toMatchObject({
			characterFiles: 3,
			jinxesTested: 1,
			characterWaits: 0,
			charactersDone: 3,
			jinxesDone: 1
		});
	});

	it('counts the tests the scaffold adds as waiting, and they cite the wiki', () => {
		const input = withFile(covered(), 'chef', renderCharacterTests(chef, ['Two evil pairs', '']));
		const report = checkCoverage(
			withFile(input, 'devilsadvocate', {
				tests: [written('Example 1', wikiUrl("Devil's Advocate")), renderJinxTest(advocate, monsta)]
			})
		);
		expect(report.problems).toEqual([]);
		expect(report).toMatchObject({ characterWaits: 2, charactersDone: 2, jinxWaits: 1 });
		expect(renderCharacterTests(chef, ['Two evil pairs', '']).tests.map((t) => t.name)).toEqual([
			'Example 1: Two evil pairs',
			'Example 2'
		]);
	});

	it('fails when a character or jinx has no test', () => {
		const input = withFile(covered(), 'chef', undefined);
		const noJinx = withFile(input, 'lilmonsta', {
			tests: [written('Example 1', wikiUrl("Lil' Monsta"))]
		});
		expect(checkCoverage(noJinx).problems).toEqual([
			'src/lib/core/data/rules/chef.tests.json: missing, or no test of its own (run npm run scaffold:rules-tests)',
			`jinx lilmonsta + devilsadvocate: no test names it ("jinx") in either character's tests file`
		]);
	});

	it('flags a tests file with no wiki source, an unknown character, and an unknown jinx', () => {
		let input = withFile(covered(), 'chef', {
			tests: [written('a', 'x', { jinx: 'lilmonsta' }), written('b', 'x')]
		});
		input = withFile(input, 'nobody', { tests: [] });
		expect(checkCoverage(input).problems).toEqual([
			'src/lib/core/data/rules/nobody.tests.json: no character with this id in roles.json',
			`src/lib/core/data/rules/chef.tests.json: no test's source cites https://wiki.bloodontheclocktower.com/Chef`,
			'src/lib/core/data/rules/chef.tests.json: "a" names a jinx with lilmonsta, which jinxes.json does not have'
		]);
	});
});
