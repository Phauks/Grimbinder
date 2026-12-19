/**
 * The official Fabled and Loric as special rule files (M103, Trevor 2026-12-18: Fabled and Loric
 * become rule files). Each is built from TPI's data as it loads (`roles.json`) and its rules
 * block (`data/rules/<id>.json`), never copied by hand, so an update to TPI's data flows through.
 * Its night order stays TPI's night sheet, which places every official character, so its token
 * gives no night numbers.
 */
import { BOTC } from '#lib/core/data/ruleset/botc.ts';
import { typeRole } from '#lib/core/data/ruleset/ports.ts';
import type { GameData } from '#lib/core/data/game-data.ts';
import type { Character } from '#lib/core/data/types.ts';
import { rulesFileOf } from '#lib/core/data/rules/index.ts';
import { currentGame } from './games.ts';
import { parseSpecialRule } from './validate.ts';
import { SPECIAL_RULE_FORMAT, type RuleToken, type SpecialRule } from './types.ts';

/** Where the official characters' data comes from. */
const TPI_DATA = {
	title: 'The Pandemonium Institute’s character data',
	url: 'https://github.com/ThePandemoniumInstitute/botc-release'
};

/** Whether a character is one of Blood on the Clocktower's rule characters (a Fabled or Loric). */
const isOfficialRuleCharacter = (character: Character): boolean =>
	character.edition !== undefined && typeRole(BOTC, character.type) === 'rule';

/** A Fabled's or Loric's token: its character's fields, as TPI's script format writes them. */
function tokenOf(character: Character): RuleToken {
	const token: RuleToken = { ability: character.ability };
	if (character.flavor !== undefined) token.flavor = character.flavor;
	if (character.setup) token.setup = true;
	if (character.reminders.length) token.reminders = [...character.reminders];
	if (character.remindersGlobal.length) token.remindersGlobal = [...character.remindersGlobal];
	if (character.firstNightReminder !== undefined)
		token.firstNightReminder = character.firstNightReminder;
	if (character.otherNightReminder !== undefined)
		token.otherNightReminder = character.otherNightReminder;
	if (character.special.length) token.special = [...character.special];
	return token;
}

/**
 * One official Fabled or Loric as the rule file one would write for it: its rules block as its
 * file in `data/rules/` has it, so a preset there stays a preset.
 */
function officialRuleFileJson(character: Character): Record<string, unknown> {
	const rules = rulesFileOf(character.id);
	return {
		kind: 'special-rule',
		format: SPECIAL_RULE_FORMAT,
		id: character.id,
		name: character.name,
		games: [currentGame(BOTC)],
		sources: [TPI_DATA],
		setup: {},
		group: character.type,
		token: tokenOf(character),
		...(rules !== undefined ? { rules } : {})
	};
}

/** One official Fabled or Loric as a rule file, read by the special rule reader. */
function officialRuleFile(character: Character): SpecialRule {
	const read = parseSpecialRule(officialRuleFileJson(character));
	if (!read.ok) throw new Error(`${character.id} as a rule file: ${read.issues.join('; ')}`);
	return read.rule;
}

/** Every official Fabled and Loric as a rule file, in TPI's order. */
export function officialRuleFiles(data: GameData): SpecialRule[] {
	return data.characters.filter(isOfficialRuleCharacter).map(officialRuleFile);
}
