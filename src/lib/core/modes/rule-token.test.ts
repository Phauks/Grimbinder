/**
 * A special rule's group and token (M103): the group must be a rule type of every game the file
 * names, a token needs a group, and the token holds only a script character's fields.
 */
import { describe, expect, it } from 'vitest';
import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';
import { rulesetById } from '#lib/core/data/ruleset/index.ts';
import { currentGame } from './games.ts';
import { SPECIAL_RULE_FORMAT } from './types.ts';
import { parseGameMode, parseSpecialRule } from './validate.ts';
import { addTestGames, BAR_THE_DOORS } from '#lib/core/testing/games/index.ts';

addTestGames();

const houseFabled = {
	kind: 'special-rule',
	format: SPECIAL_RULE_FORMAT,
	id: 'house-fabled',
	name: 'House Fabled',
	games: [currentGame(MAIN_GAME)],
	sources: [],
	setup: {},
	group: 'fabled',
	token: {
		ability: 'Each night, a dead player may whisper to the Storyteller.',
		reminders: ['Whispered'],
		otherNight: 12,
		otherNightReminder: 'Wake the dead player who asked to whisper.'
	},
	rules: { reminderTargets: { Whispered: { seat: 'any' } } }
};

const issues = (file: unknown) => {
	const read = parseSpecialRule(file);
	return read.ok ? [] : read.issues;
};

describe('a special rule’s group and token', () => {
	it('reads a homebrew Fabled', () => {
		const read = parseSpecialRule(houseFabled);
		expect(read.ok ? [] : read.issues).toEqual([]);
		if (read.ok) expect(read.rule).toMatchObject({ group: 'fabled', token: houseFabled.token });
	});

	it('reads a token as a script’s character is read', () => {
		expect(issues({ ...houseFabled, token: { ...houseFabled.token, otherNight: 'late' } })).toEqual(
			expect.arrayContaining([expect.stringMatching(/^token\.otherNight: /)])
		);
	});

	it('needs a rule type of every game it names', () => {
		expect(issues({ ...houseFabled, group: 'townsfolk' })).toEqual([
			'group: Last Orders has no rule type townsfolk'
		]);
		const werewolf = rulesetById(BAR_THE_DOORS.id)!;
		expect(issues({ ...houseFabled, games: [currentGame(werewolf)] })).toEqual([
			`group: ${werewolf.name} has no rule type fabled`
		]);
	});

	it('needs a group for a token, and only a character’s fields in it', () => {
		const noGroup: Partial<typeof houseFabled> = { ...houseFabled };
		delete noGroup.group;
		expect(issues(noGroup)).toEqual(['token: needs a group, which says where the token shows']);
		expect(
			issues({ ...houseFabled, token: { ...houseFabled.token, team: 'loric', colour: 'red' } })
		).toEqual(['token.team: is the file’s group', 'token.colour: is not a token field']);
		expect(issues({ ...houseFabled, token: { reminders: 'Whispered' } })).toEqual(
			expect.arrayContaining([expect.stringMatching(/^token\.ability: /)])
		);
	});

	it('leaves a plain special rule without one, and keeps them off a game mode', () => {
		const plain: Partial<typeof houseFabled> = { ...houseFabled };
		delete plain.group;
		delete plain.token;
		expect(issues(plain)).toEqual([]);
		const mode = parseGameMode({
			...houseFabled,
			kind: 'game-mode',
			setup: { counts: { kind: 'table' } }
		});
		expect(mode.ok ? [] : mode.issues).toEqual([
			'group: only a special rule has one, and this file is a game mode',
			'token: only a special rule has one, and this file is a game mode'
		]);
	});
});
