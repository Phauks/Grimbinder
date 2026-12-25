/**
 * The official Fabled and Loric as rule files (M103): built from TPI's data, each reads back
 * through the special rule reader unchanged, shows as the same character, and is the same rule
 * source as the Fabled or Loric in play is today.
 */
import { describe, expect, it } from 'vitest';
import {
	castGame,
	gameData,
	inPlayRules
} from '#lib/core/testing/official-fixtures.test-support.ts';
import { ruleSources } from '#lib/core/rules/rule-sources.ts';
import { parseCharacter } from '#lib/core/data/parse.ts';
import type { Character } from '#lib/core/data/types.ts';
import { Issues } from '#lib/core/data/validate.ts';
import { officialRuleFiles } from './official-rule-files.ts';
import { parseSpecialRule } from './validate.ts';

const files = officialRuleFiles(gameData);
const characters = gameData.byId;

describe('official Fabled and Loric as rule files', () => {
	it('makes one file for each of TPI’s 14 Fabled and 11 Loric', () => {
		expect(files.filter((f) => f.group === 'fabled')).toHaveLength(14);
		expect(files.filter((f) => f.group === 'loric')).toHaveLength(11);
	});

	it.each(files.map((f) => [f.id, f] as const))('%s keeps its rules block', (id, file) => {
		expect(file.rules).toEqual(characters.get(id)!.rules);
	});

	it.each(files.map((f) => [f.id, f] as const))('%s’s token is its character', (id, file) => {
		// Read as a script's own character is: the token under the file's id, name and group.
		const issues = new Issues();
		const read = parseCharacter(
			{ ...file.token, id: file.id, name: file.name, team: file.group },
			id,
			issues,
			{ strict: true, scriptFields: true, types: [file.group!] }
		);
		expect(issues.list).toEqual([]);
		// An official character's edition marks it official; its rules block is the file's.
		const official: Partial<Character> = { ...characters.get(id)! };
		delete official.edition;
		delete official.rules;
		expect(read).toEqual(official);
	});

	it('writes the Angel as a file that reads back unchanged', () => {
		const angel = files.find((f) => f.id === 'angel')!;
		const read = parseSpecialRule(JSON.parse(JSON.stringify(angel)));
		expect(read.ok && read.rule).toEqual(angel);
	});

	it('is the same rule source as the Fabled or Loric in play', () => {
		const { session } = castGame(['imp', 'poisoner', 'chef', 'empath', 'washerwoman']);
		const withRules = files.filter((f) => f.rules);
		expect(withRules.length).toBeGreaterThan(0);
		const asCharacters = ruleSources(
			{ ...session.game, rules: inPlayRules(withRules.map((f) => f.id)) },
			characters,
			[]
		);
		const asFiles = ruleSources({ ...session.game, rules: [] }, characters, withRules);
		expect(asFiles.map(({ id, name, rules }) => ({ id, name, rules }))).toEqual(
			asCharacters.map(({ id, name, rules }) => ({ id, name, rules }))
		);
	});
});
