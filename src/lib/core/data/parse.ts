/**
 * Parsers for TPI's data files and for scripts. They take untrusted JSON (`unknown`),
 * validate it, map TPI's `team` to our `type`, and throw a `DataError` listing every
 * problem found.
 */
import { readAlmanac, readCredit } from './character-about.ts';
import { parseCharacterRules, type CharacterRules } from './character-rules.ts';
import { parseImageColour, type ImageColour } from './image-colour.ts';
import {
	CHARACTER_TYPES,
	SPECIAL_GLOBALS,
	SPECIAL_NAMES,
	SPECIAL_TIMES,
	SPECIAL_TYPES,
	type Character,
	type CharacterType,
	type Special
} from './types.ts';
import {
	checkKeys,
	describe,
	Issues,
	isObject,
	readBoolean,
	readEnum,
	readNumber,
	readString,
	readStringArray
} from './validate.ts';

/** Character ids: lower-case letters and digits (`script-schema.json`). */
export const CHARACTER_ID_PATTERN = /^[a-z0-9]+$/;

const SPECIAL_KEYS = ['type', 'name', 'value', 'time', 'global'] as const;

export interface CharacterOptions {
	/** Allow `image`, numeric night order and `jinxes` (script characters only). */
	scriptFields: boolean;
	/** The character types `team` may name: Clocktower's, or the script's game's own too. */
	types?: readonly CharacterType[];
}

export function parseSpecial(raw: unknown, path: string, issues: Issues): Special | undefined {
	if (!isObject(raw)) {
		issues.add(path, `expected object, got ${describe(raw)}`);
		return undefined;
	}
	checkKeys(raw, SPECIAL_KEYS, path, issues);
	const type = readEnum(raw, 'type', SPECIAL_TYPES, path, issues, true);
	const name = readEnum(raw, 'name', SPECIAL_NAMES, path, issues, true);
	const time = readEnum(raw, 'time', SPECIAL_TIMES, path, issues, false);
	const global = readEnum(raw, 'global', SPECIAL_GLOBALS, path, issues, false);
	const value = raw.value;
	if (value !== undefined && typeof value !== 'string' && typeof value !== 'number') {
		issues.add(`${path}.value`, `expected string or number, got ${describe(value)}`);
	}
	if (type === undefined || name === undefined) return undefined;
	const special: Special = { type, name };
	if (typeof value === 'string' || typeof value === 'number') special.value = value;
	if (time !== undefined) special.time = time;
	if (global !== undefined) special.global = global;
	return special;
}

/** Empty night text means the character does not act that night. */
function nightText(raw: Record<string, unknown>, key: string, path: string, issues: Issues) {
	const text = readString(raw, key, path, issues, false);
	return text === undefined || text.trim() === '' ? undefined : text;
}

export function parseCharacter(
	raw: unknown,
	path: string,
	issues: Issues,
	options: CharacterOptions
): Character | undefined {
	if (!isObject(raw)) {
		issues.add(path, `expected object, got ${describe(raw)}`);
		return undefined;
	}
	const before = issues.list.length;
	const id = readString(raw, 'id', path, issues, true);
	if (id !== undefined && !CHARACTER_ID_PATTERN.test(id)) {
		issues.add(`${path}.id`, `${JSON.stringify(id)} is not lower-case letters and digits`);
	}
	const name = readString(raw, 'name', path, issues, true);
	const type = readEnum(raw, 'team', options.types ?? CHARACTER_TYPES, path, issues, true);
	const ability = readString(raw, 'ability', path, issues, true);
	const flavor = readString(raw, 'flavor', path, issues, false);
	const setup = readBoolean(raw, 'setup', path, issues) ?? false;
	const reminders = readStringArray(raw, 'reminders', path, issues) ?? [];
	const remindersGlobal = readStringArray(raw, 'remindersGlobal', path, issues) ?? [];
	const firstNightReminder = nightText(raw, 'firstNightReminder', path, issues);
	const otherNightReminder = nightText(raw, 'otherNightReminder', path, issues);

	const special: Special[] = [];
	if (raw.special !== undefined) {
		if (Array.isArray(raw.special)) {
			raw.special.forEach((item, i) => {
				const parsed = parseSpecial(item, `${path}.special[${i}]`, issues);
				if (parsed) special.push(parsed);
			});
		} else {
			issues.add(`${path}.special`, `expected array, got ${describe(raw.special)}`);
		}
	}

	let image: string | string[] | undefined;
	let imageColour: ImageColour | undefined;
	let firstNight: number | undefined;
	let otherNight: number | undefined;
	let rules: CharacterRules | undefined;
	if (options.scriptFields) {
		if (typeof raw.image === 'string') image = raw.image;
		else if (raw.image !== undefined) image = readStringArray(raw, 'image', path, issues);
		if (raw.imageColour !== undefined)
			imageColour = parseImageColour(raw.imageColour, `${path}.imageColour`, issues);
		firstNight = readNumber(raw, 'firstNight', path, issues);
		otherNight = readNumber(raw, 'otherNight', path, issues);
		if (raw.rules !== undefined)
			rules = parseCharacterRules(raw.rules, `${path}.rules`, issues, [
				...reminders,
				...remindersGlobal
			]);
	}

	if (issues.list.length > before) return undefined;
	const character: Character = {
		id: id!,
		name: name!,
		type: type!,
		ability: ability!,
		setup,
		reminders,
		remindersGlobal,
		special
	};
	if (flavor !== undefined) character.flavor = flavor;
	if (firstNightReminder !== undefined) character.firstNightReminder = firstNightReminder;
	if (otherNightReminder !== undefined) character.otherNightReminder = otherNightReminder;
	if (image !== undefined) character.image = image;
	if (imageColour !== undefined) character.imageColour = imageColour;
	if (firstNight !== undefined) character.firstNight = firstNight;
	if (rules !== undefined) character.rules = rules;
	if (options.scriptFields) {
		const almanac = readAlmanac(raw.almanac);
		if (almanac) character.almanac = almanac;
		const credit = readCredit(raw.credit);
		if (credit) character.credit = credit;
		if (raw.ai === true) character.ai = true;
	}
	if (otherNight !== undefined) character.otherNight = otherNight;
	return character;
}

/** Order-independent key for a pair of character ids. */
export function pairKey(a: string, b: string): string {
	return a < b ? `${a}+${b}` : `${b}+${a}`;
}

/**
 * Lower-cases an id, folds accented letters to their base letter (NFKD) and drops anything
 * that is not a letter or digit, so "Fortune Teller", "fortune_teller" and "Lil' Monsta"
 * become TPI's `fortuneteller` and `lilmonsta`. Ids in other scripts (Cyrillic, Greek)
 * normalise to an empty string; callers must handle that (see `script.ts`).
 */
export function normaliseCharacterId(id: string): string {
	return id
		.normalize('NFKD')
		.toLowerCase()
		.replace(/[^a-z0-9]/g, '');
}
