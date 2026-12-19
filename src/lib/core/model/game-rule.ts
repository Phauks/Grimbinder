/**
 * A special rule the game keeps (M103 step 2, Trevor 2026-12-18: Fabled and Loric become rule
 * files, and adding one mid-game is how rules change mid-game). The game holds the whole file,
 * so a rule someone deletes from their Library later still plays in a game that has it. It lives
 * in the model, below the modes that write such files (`core/modes/types.ts`).
 */
import type { CharacterRules } from '#lib/core/data/character-rules.ts';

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
	name: string;
	group?: string;
	token?: RuleToken;
	setup: { text?: readonly string[] };
	rules?: CharacterRules;
}
