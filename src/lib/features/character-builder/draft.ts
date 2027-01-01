/**
 * The character on the Character builder, kept on this device so leaving the page loses
 * nothing. Versioned; another version is not read (no migrations, CLAUDE.md).
 */
import type { Character, CharacterType } from '#lib/core/data/index.ts';
import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
import { readAlmanac, readCredit } from '#lib/core/data/character-about.ts';
import { parseImageColour } from '#lib/core/data/image-colour.ts';
import { Issues } from '#lib/core/data/validate.ts';
import { TYPE_ID } from '#lib/core/data/field-spec.ts';
import { emptyCharacterFields, type CharacterFields } from '#lib/core/rules/character-builder.ts';
import { isGivenName, randomCharacterName } from '#lib/core/rules/new-character-name.ts';
import { builderRuleset, knownGame } from '#lib/core/data/game-characters.ts';
import { FIRST_GAME } from '#lib/core/data/games/first-game.ts';

export const CHARACTER_DRAFT_VERSION = 1;

export interface CharacterDraft {
	version: typeof CHARACTER_DRAFT_VERSION;
	/**
	 * The game the character is built for (Trevor, 2026-12-18), as a ruleset id; its type is one
	 * of that game's. Absent: the main game.
	 */
	game?: string;
	fields: CharacterFields;
	/** The saved character this draft edits; saving replaces it. */
	editing?: string;
}

/**
 * A new character: empty but for a random name of its own, so new characters never share a
 * name or an id (Trevor, 2026-11-12). `taken`: names already used, such as saved characters'.
 */
export function emptyCharacterDraft(taken: Iterable<string> = [], game?: string): CharacterDraft {
	const fields = { ...emptyCharacterFields(), name: randomCharacterName(taken) };
	if (!game) return { version: CHARACTER_DRAFT_VERSION, fields };
	return { version: CHARACTER_DRAFT_VERSION, game, fields: withGameType(fields, game) };
}

/** The game's own types, the ones a character built for it may have. */
export function gameTypes(game: string | undefined): CharacterType[] {
	return builderRuleset(game).types.map((t) => t.id);
}

/** The fields with a type of `game`'s: the same one when the game has it, else its first. */
export function withGameType(fields: CharacterFields, game: string | undefined): CharacterFields {
	const types = gameTypes(game);
	return types.includes(fields.team) || !types[0] ? fields : { ...fields, team: types[0] };
}

function isObject(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const text = (value: unknown) => (typeof value === 'string' ? value : '');
const texts = (value: unknown) =>
	Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
const position = (value: unknown) =>
	typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined;

/** A stored draft, or an empty one for the first game when missing, damaged or from a newer build. */
export function parseCharacterDraft(raw: unknown): CharacterDraft {
	if (!isObject(raw) || raw.version !== CHARACTER_DRAFT_VERSION || !isObject(raw.fields)) {
		return emptyCharacterDraft([], FIRST_GAME.id);
	}
	const f = raw.fields;
	const team: CharacterType =
		typeof f.team === 'string' && TYPE_ID.test(f.team) ? f.team : 'townsfolk';
	const fields: CharacterFields = {
		id: text(f.id),
		name: text(f.name),
		team,
		ability: text(f.ability),
		flavor: text(f.flavor),
		image: text(f.image),
		reminders: texts(f.reminders),
		remindersGlobal: texts(f.remindersGlobal),
		firstNightReminder: text(f.firstNightReminder),
		otherNightReminder: text(f.otherNightReminder)
	};
	const otherImages = texts(f.otherImages);
	if (otherImages.length) fields.otherImages = otherImages;
	const imageColour =
		f.imageColour === undefined
			? undefined
			: parseImageColour(f.imageColour, 'imageColour', new Issues());
	if (imageColour) fields.imageColour = imageColour;
	const firstNight = position(f.firstNight);
	if (firstNight !== undefined) fields.firstNight = firstNight;
	const otherNight = position(f.otherNight);
	if (otherNight !== undefined) fields.otherNight = otherNight;
	if (typeof f.setup === 'boolean') fields.setup = f.setup;
	if (isObject(f.rules)) fields.rules = { ...f.rules };
	const almanac = readAlmanac(f.almanac);
	if (almanac) fields.almanac = almanac;
	const credit = readCredit(f.credit);
	if (credit) fields.credit = credit;
	if (f.ai === true) fields.ai = true;
	const game = knownGame(raw.game);
	return {
		version: CHARACTER_DRAFT_VERSION,
		...(game ? { game } : {}),
		fields,
		...(typeof raw.editing === 'string' ? { editing: raw.editing } : {})
	};
}

export function isEmptyCharacterDraft(draft: CharacterDraft): boolean {
	const f = draft.fields;
	return (
		(!f.name.trim() || isGivenName(f.name)) &&
		!f.ability.trim() &&
		!f.flavor.trim() &&
		!f.image.trim() &&
		!f.id.trim() &&
		f.reminders.length === 0 &&
		f.remindersGlobal.length === 0 &&
		!f.firstNightReminder.trim() &&
		!f.otherNightReminder.trim()
	);
}

/** The Character builder form's tabs (M82): the character, its night, its rules. */
export type CharacterFormTab = 'character' | 'night' | 'rules';

/** A game of one's own a character is being made for, which the app doesn't list as a game. */
export interface OwnGame {
	ruleset: Ruleset;
	/** Its other characters, which this one's rules and setup changes can name. */
	characters: readonly Character[];
}
