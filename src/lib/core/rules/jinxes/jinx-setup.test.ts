/**
 * `partnerSetup` and `partnerInPlay` jinxes at setup (`jinx-setup.ts`) and the setup changes that may apply
 * through them (`analyseSetup`'s `mayApply`). The official cases are tested with their jinx,
 * in `jinxes/alchemist__summoner.test.ts` and `jinxes/alchemist__marionette.test.ts`.
 */
import { describe, expect, it } from 'vitest';
import type { Character } from '#lib/core/data/types.ts';
import { readJinxRules } from '#lib/core/data/jinx-read.ts';
import { Issues } from '#lib/core/data/validate.ts';
import { testGameData } from '#lib/core/testing/game-data.ts';
import { abilityJinxSetup } from './jinx-setup.ts';
import { analyseSetup } from '#lib/core/rules/setup/setup.ts';

const data = testGameData();
const lookup = (id: string) => data.byId.get(id);
const of = (...ids: string[]) => ids.map((id) => lookup(id)!);

describe('partnerSetup and partnerInPlay in a jinxes block', () => {
	it('reads true or an object, and nothing else', () => {
		const issues = new Issues();
		const good = { a: { partnerSetup: true }, b: { partnerInPlay: { when: ['partner-alive'] } } };
		expect(readJinxRules(good, 'jinxes', issues)).toEqual({
			a: { partnerSetup: {} },
			b: { partnerInPlay: { when: ['partner-alive'] } }
		});
		expect(issues.list).toEqual([]);
		const bad = new Issues();
		readJinxRules({ a: { partnerSetup: 'sometimes' } }, 'jinxes', bad);
		expect(bad.list.map((i) => i.split(': ')[0])).toEqual(['jinxes.a.partnerSetup', 'jinxes.a']);
	});
});

describe('abilityJinxSetup', () => {
	// A homebrew character whose own jinx makes the Railroad Tycoon's setup change apply through it.
	const votesnatcher: Character = {
		...lookup('assayer')!,
		id: 'votesnatcher',
		name: 'Vote Snatcher',
		rules: { jinxes: { railroadtycoon: { partnerSetup: {} } } }
	};
	const find = (id: string) => (id === 'votesnatcher' ? votesnatcher : lookup(id));

	it("reads a homebrew character's own jinx, with the partner on the script", () => {
		const out = abilityJinxSetup(['votesnatcher'], ['votesnatcher', 'railroadtycoon'], find);
		expect(out.mayApply).toEqual([
			{ character: lookup('railroadtycoon'), as: 'Vote Snatcher with the Railroad Tycoon ability' }
		]);
		expect(out.notes).toEqual([]);
		expect(abilityJinxSetup(['votesnatcher'], ['votesnatcher'], find).mayApply).toEqual([]);
		expect(abilityJinxSetup([], ['votesnatcher', 'railroadtycoon'], find).mayApply).toEqual([]);
	});

	it('reads the jinx from the chosen character only', () => {
		expect(abilityJinxSetup(['rainmaker'], ['assayer', 'rainmaker'], lookup)).toEqual({
			mayApply: [],
			notes: []
		});
	});
});

describe('analyseSetup with a setup change that may apply', () => {
	// 7 players: 5 Townsfolk, 0 Outsiders, 1 Minion, 1 Demon.
	const seven = of(
		'cardcounter',
		'pianoplayer',
		'deputy',
		'sheriff',
		'saloonowner',
		'apothecary',
		'outlaw'
	);

	it("allows a delta's counts as well as the usual ones", () => {
		const result = analyseSetup({
			players: 7,
			inPlay: seven,
			mayApply: [
				{
					character: lookup('railroadtycoon')!,
					as: 'Vote Snatcher with the Railroad Tycoon ability'
				}
			]
		});
		expect(result.expected.outsider).toEqual([0, 2]);
		expect(result.warnings).toEqual([]);
		expect(result.reasons.outsider).toEqual([
			'Vote Snatcher with the Railroad Tycoon ability: +2 Outcasts'
		]);
	});

	it("allows a set count as well as the sheet's, and keeps a chosen one's", () => {
		const rainmaker = { character: lookup('rainmaker')!, as: 'Assayer with the Rainmaker ability' };
		const result = analyseSetup({ players: 7, inPlay: seven, mayApply: [rainmaker] });
		expect(result.expected.demon).toEqual([0, 1]);
		expect(result.notes).toEqual([
			'Assayer with the Rainmaker ability: Put a Citizen in the bag instead of the Beast.'
		]);
		const withSummoner = analyseSetup({
			players: 7,
			inPlay: of(
				'cardcounter',
				'pianoplayer',
				'deputy',
				'sheriff',
				'saloonowner',
				'folkhero',
				'rainmaker'
			),
			mayApply: [rainmaker]
		});
		expect(withSummoner.expected.demon).toEqual([0]);
	});
});
