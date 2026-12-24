/**
 * A special rule's group and token (M103, Trevor 2026-12-18: Fabled and Loric become rule files).
 * A rule with a group belongs with one of its games' rule types, such as Blood on the
 * Clocktower's Fabled or Loric, and its token is how it shows on the board: the fields of TPI's
 * script format for a character, read by the same reader as a script's own character
 * (`parseCharacter`), so a rule written out as a script entry reads back the same.
 */
import { normaliseCharacterId, parseCharacter } from '#lib/core/data/parse.ts';
import { rulesetById } from '#lib/core/data/ruleset/index.ts';
import { typeRole } from '#lib/core/data/ruleset/ports.ts';
import { isObject, Issues } from '#lib/core/data/validate.ts';
import type { RuleToken } from './types.ts';

/** The fields a token may set: a script character's, less what the file itself says. */
const TOKEN_FIELDS = [
	'ability',
	'flavor',
	'setup',
	'reminders',
	'remindersGlobal',
	'image',
	'imageColour',
	'firstNight',
	'firstNightReminder',
	'otherNight',
	'otherNightReminder',
	'special'
] as const satisfies readonly (keyof RuleToken)[];

/** Where a field a token can't set is said instead. */
const SAID_ELSEWHERE: Record<string, string> = {
	id: 'is the file’s id',
	name: 'is the file’s name',
	team: 'is the file’s group',
	edition: 'only an official character has an edition',
	jinxes: 'a rule has no jinxes',
	rules: 'goes in the file’s rules'
};

/**
 * Checks a special rule's `group` and `token`, adding each problem under its path. The group
 * must be a type that every game the file names runs as a rule; a token needs a group, so the
 * board knows where to show it.
 */
export function checkRuleToken(
	value: Record<string, unknown>,
	add: (path: string, message: string) => void
): void {
	const { group, token } = value;
	if (group !== undefined) {
		if (typeof group !== 'string' || !group) add('group', 'must be a type id');
		else
			for (const named of Array.isArray(value.games) ? value.games : []) {
				const game = isObject(named) && typeof named.id === 'string' && rulesetById(named.id);
				if (game && typeRole(game, group) !== 'rule')
					add('group', `${game.name} has no rule type ${group}`);
			}
	}
	if (token === undefined) return;
	if (!isObject(token)) {
		add('token', 'must be an object');
		return;
	}
	if (group === undefined) add('token', 'needs a group, which says where the token shows');
	for (const key of Object.keys(token)) {
		if (SAID_ELSEWHERE[key]) add(`token.${key}`, SAID_ELSEWHERE[key]);
		else if (!(TOKEN_FIELDS as readonly string[]).includes(key))
			add(`token.${key}`, 'is not a token field');
	}
	const issues = new Issues();
	parseCharacter(asCharacterEntry(value, token), 'token', issues, {
		strict: false,
		scriptFields: true,
		types: [typeof group === 'string' && group ? group : 'rule']
	});
	for (const issue of issues.list) {
		const at = issue.indexOf(': ');
		const path = issue.slice(0, at);
		// The file's own id and name are checked as the file's.
		if (path === 'token.id' || path === 'token.name' || path === 'token.team') continue;
		add(path, issue.slice(at + 2));
	}
}

/**
 * The token as a script's character entry: its fields, under the file's id (as a character id),
 * name and group. The board shows a rule with a token as this character.
 */
function asCharacterEntry(file: Record<string, unknown>, token: Record<string, unknown>) {
	const fields = Object.fromEntries(
		Object.entries(token).filter(([key]) => (TOKEN_FIELDS as readonly string[]).includes(key))
	);
	return {
		...fields,
		id: typeof file.id === 'string' ? normaliseCharacterId(file.id) || 'rule' : 'rule',
		name: typeof file.name === 'string' && file.name.trim() ? file.name : 'Rule',
		team: typeof file.group === 'string' && file.group ? file.group : 'rule'
	};
}
