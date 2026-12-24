/**
 * A special rule the game keeps (M103 step 2, Trevor 2026-12-18: Fabled and Loric become rule
 * files, and adding one mid-game is how rules change mid-game). The game holds the whole file,
 * so a rule someone deletes from their Library later still plays in a game that has it. It lives
 * in the model, below the modes that write such files (`core/modes/types.ts`).
 */
import type { CharacterRules } from '#lib/core/data/character-rules.ts';
import type { ImageColour } from '#lib/core/data/image-colour.ts';
import type { Character, CharacterName } from '#lib/core/data/types.ts';

/**
 * A rule's token, in the fields of TPI's script format for a character (script-schema.json), so
 * a script can carry it as a Fabled or Loric entry and get it back: its ability line, its
 * reminder tokens, its picture and its night steps. Its id, name and type are the file's.
 */
export interface RuleToken {
	ability: string;
	flavor?: string;
	/** True when it changes setup. */
	setup?: boolean;
	reminders?: string[];
	remindersGlobal?: string[];
	/** Its picture's link, or links. An official one uses the app's own icon. */
	image?: string | string[];
	/** The colour its picture is shown in. */
	imageColour?: ImageColour;
	/** Its place in the first night's order, and the Storyteller's text there. */
	firstNight?: number;
	firstNightReminder?: string;
	/** Its place in other nights' order, and the Storyteller's text there. */
	otherNight?: number;
	otherNightReminder?: string;
	/** TPI's special app features, as a character's `special`. */
	special?: unknown[];
}

/**
 * What the game reads of a special rule file it keeps: its id and name, its group and token when
 * it is a Fabled or Loric, its own lines, and its rules block. The game keeps the rest of the
 * file as it came.
 */
export interface GameRule {
	id: string;
	/** A Fabled's or Loric's name, or the file's. */
	name: CharacterName | string;
	group?: string;
	token?: RuleToken;
	setup: { text?: readonly string[]; bluffs?: { count: number } };
	rules?: CharacterRules;
}

/** A character's token: its fields, as TPI's script format writes them. */
export function tokenOf(character: Character): RuleToken {
	const token: RuleToken = { ability: character.ability };
	if (character.flavor !== undefined) token.flavor = character.flavor;
	if (character.setup) token.setup = true;
	if (character.reminders.length) token.reminders = [...character.reminders];
	if (character.remindersGlobal.length) token.remindersGlobal = [...character.remindersGlobal];
	if (character.image !== undefined) token.image = character.image;
	if (character.imageColour !== undefined) token.imageColour = { ...character.imageColour };
	if (character.firstNight !== undefined) token.firstNight = character.firstNight;
	if (character.firstNightReminder !== undefined)
		token.firstNightReminder = character.firstNightReminder;
	if (character.otherNight !== undefined) token.otherNight = character.otherNight;
	if (character.otherNightReminder !== undefined)
		token.otherNightReminder = character.otherNightReminder;
	if (character.special.length) token.special = [...character.special];
	return token;
}

/**
 * A Fabled or Loric as the rule the game keeps for it (M103): its id, name and type as the rule's
 * id, name and group, its token, and its rules block.
 */
export function ruleOfCharacter(character: Character): GameRule {
	// Plain data, as the game is saved and synced: a character from a script can be a proxy of
	// the page's, which a saved game can't hold.
	return plainRule({
		id: character.id,
		name: character.name,
		group: character.type,
		token: tokenOf(character),
		setup: {},
		...(character.rules ? { rules: character.rules } : {})
	});
}

/** A rule as plain data, nothing of whoever passed it in: a rule file is only ever JSON. */
export function plainRule(rule: GameRule): GameRule {
	return JSON.parse(JSON.stringify(rule)) as GameRule;
}
