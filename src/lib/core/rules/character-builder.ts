/**
 * The Character builder (Trevor, 2026-10-17): a homebrew character written by the user, kept
 * as the character object TPI's script format uses (`script-schema.json`), so the Script
 * builder, saved scripts and every other part of the app read it like any homebrew character
 * from a script.
 */
import {
	CHARACTER_ID_PATTERN,
	type Character,
	type CharacterName,
	type CharacterType,
	type GameData,
	type ReminderLabel
} from '#lib/core/data/index.ts';
import type { CharacterAlmanac, CharacterCredit } from '#lib/core/data/types.ts';
import { readAlmanac, readCredit } from '#lib/core/data/character-about.ts';
import { parseImageColour, type ImageColour } from '#lib/core/data/image-colour.ts';
import { TYPE_ID } from '#lib/core/data/field-spec.ts';
import { parseCharacterRules, readableRules } from '#lib/core/data/character-rules.ts';
import { Issues } from '#lib/core/data/validate.ts';
import { parseCharacter } from '#lib/core/data/parse.ts';
import { withSpecialParts } from '#lib/core/data/tpi-special-hooks.ts';
import { abilityChoice, choiceRule } from '#lib/core/rules/abilities/ability-parts.ts';
import { bracketText, unreadSetupClauses } from '#lib/core/rules/setup/setup-modifiers.ts';
import type { HomebrewEntry } from '#lib/core/rules/setup/script-builder.ts';
import type { NightPlace } from '#lib/core/data/parts/night-order.ts';
import type { Night } from '#lib/core/model/overrides.ts';

/** What the builder's form holds; text fields are kept as typed until the entry is made. */
export interface CharacterFields {
	/** Empty: made from the name. */
	id: string;
	name: string;
	team: CharacterType;
	ability: string;
	flavor: string;
	/** The icon: a link, one of the app's emoji, or an uploaded picture as a `data:` address. */
	image: string;
	/** The entry's other pictures, for its other teams; kept until another icon is chosen. */
	otherImages?: string[];
	/** The colour the icon is shown in; absent: its own colours. */
	imageColour?: ImageColour;
	reminders: string[];
	remindersGlobal: string[];
	firstNightReminder: string;
	otherNightReminder: string;
	/** Position in the first night's order (TPI's numbers); absent when it does not act. */
	firstNight?: number;
	otherNight?: number;
	/** Absent: follows the ability, which changes setup when it has [bracketed] text. */
	setup?: boolean;
	/**
	 * The character's `rules` block as written, kept whole so editing never drops a rule the
	 * form has no field for (P4); the form changes only its night position (M59).
	 */
	rules?: Record<string, unknown>;
	/** An imported character's almanac and credit, kept so editing never drops them. */
	almanac?: CharacterAlmanac;
	credit?: CharacterCredit;
	/** The Helper wrote some of it, which Publish says for as long as the character lives. */
	ai?: true;
}

export function emptyCharacterFields(): CharacterFields {
	return {
		id: '',
		name: '',
		team: 'townsfolk',
		ability: '',
		flavor: '',
		image: '',
		reminders: [],
		remindersGlobal: [],
		firstNightReminder: '',
		otherNightReminder: ''
	};
}

/** A character id from a name: lower-case letters and digits, as the format requires. */
export function characterIdFor(name: string): string {
	return name
		.normalize('NFKD')
		.toLowerCase()
		.replace(/[^a-z0-9]/g, '');
}

/** The id the entry gets: the typed one, else one made from the name. */
export function fieldsId(fields: CharacterFields): string {
	return fields.id.trim() ? characterIdFor(fields.id) : characterIdFor(fields.name);
}

/** Whether the character changes setup: as set, else from [bracketed] ability text. */
export function changesSetup(fields: CharacterFields): boolean {
	return fields.setup ?? bracketText(fields.ability) !== undefined;
}

/**
 * The fields with Changes setup switched `on`. Kept only where it differs from what the
 * ability says, so a switch put back to match the ability follows the ability again.
 */
export function withSetupSwitch(fields: CharacterFields, on: boolean): CharacterFields {
	const next = { ...fields };
	if (on === (bracketText(fields.ability) !== undefined)) delete next.setup;
	else next.setup = on;
	return next;
}

/**
 * The fields with a new ability. Once its [setup] bracket changes, Changes setup follows the
 * ability again (Trevor, 2026-12-16: the builder was "not reactive enough"): adding a setup
 * change turns it on even after it was switched off by hand. So does the rule for how many
 * players it chooses.
 */
export function withAbility(fields: CharacterFields, ability: string): CharacterFields {
	const next = { ...fields, ability };
	if (bracketText(ability) !== bracketText(fields.ability)) delete next.setup;
	return withChoiceRule(next, fields);
}

/**
 * The fields with the rules saying how many players the ability chooses (`chooses`), once that
 * changes; the reminder picked for it on the Rules tab is kept, and so is a rule set there while
 * the ability's choice is the same.
 */
function withChoiceRule(next: CharacterFields, before: CharacterFields): CharacterFields {
	const ruleOf = ({ ability, name }: CharacterFields) => {
		const choice = abilityChoice(ability, name);
		return choice && choiceRule(choice);
	};
	const rule = ruleOf(next);
	if (JSON.stringify(rule) === JSON.stringify(ruleOf(before))) return next;
	const { chooses, ...rules } = next.rules ?? {};
	const token = isRecord(chooses) ? chooses.token : undefined;
	if (rule) next.rules = { ...rules, chooses: { ...rule, ...(token ? { token } : {}) } };
	else if (Object.keys(rules).length) next.rules = rules;
	else delete next.rules;
	return next;
}

const words = (list: readonly string[]) => list.map((s) => s.trim()).filter(Boolean);
const position = (n: number | undefined) =>
	n !== undefined && Number.isFinite(n) && n > 0 ? n : undefined;

/** The character as a script's character object; empty fields are left out. */
export function characterEntry(fields: CharacterFields): HomebrewEntry {
	const entry: Record<string, unknown> = {
		id: fieldsId(fields),
		name: fields.name.trim(),
		team: fields.team,
		ability: fields.ability.trim()
	};
	const flavor = fields.flavor.trim();
	if (flavor) entry.flavor = flavor;
	const image = fields.image.trim();
	if (image) entry.image = fields.otherImages?.length ? [image, ...fields.otherImages] : image;
	if (image && fields.imageColour) entry.imageColour = { ...fields.imageColour };
	if (changesSetup(fields)) entry.setup = true;
	const reminders = words(fields.reminders);
	if (reminders.length) entry.reminders = reminders;
	const remindersGlobal = words(fields.remindersGlobal);
	if (remindersGlobal.length) entry.remindersGlobal = remindersGlobal;
	const first = fields.firstNightReminder.trim();
	const firstAt = position(fields.firstNight);
	// Without a position it acts at an unplaced spot the Storyteller sees in the night order.
	if (firstAt) entry.firstNight = firstAt;
	if (first) entry.firstNightReminder = first;
	const other = fields.otherNightReminder.trim();
	const otherAt = position(fields.otherNight);
	// Without a position it acts at an unplaced spot the Storyteller sees in the night order.
	if (otherAt) entry.otherNight = otherAt;
	if (other) entry.otherNightReminder = other;
	if (fields.rules && Object.keys(fields.rules).length) entry.rules = fields.rules;
	if (fields.almanac) entry.almanac = { ...fields.almanac };
	if (fields.credit) entry.credit = { ...fields.credit };
	if (fields.ai) entry.ai = true;
	return entry;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === 'object' && value !== null && !Array.isArray(value);

/** Where the character wakes on `night`, as its rules say; undefined when they don't. */
export function nightPlaceOf(fields: CharacterFields, night: Night): NightPlace | undefined {
	const order = fields.rules?.nightOrder;
	const place = isRecord(order) ? order[night] : undefined;
	if (!isRecord(place)) return undefined;
	const out: NightPlace = {};
	if (typeof place.stage === 'string') out.stage = place.stage as NightPlace['stage'];
	if (typeof place.after === 'string') out.after = place.after;
	return out.stage || out.after ? out : undefined;
}

/** The rules with the character's place on `night` set (or cleared), the rest kept. */
export function withNightPlace(
	fields: CharacterFields,
	night: Night,
	place: NightPlace | undefined
): Record<string, unknown> | undefined {
	const rules = { ...fields.rules };
	const order = isRecord(rules.nightOrder) ? { ...rules.nightOrder } : {};
	if (place) order[night] = place;
	else delete order[night];
	if (Object.keys(order).length) rules.nightOrder = order;
	else delete rules.nightOrder;
	return Object.keys(rules).length ? rules : undefined;
}

const text = (value: unknown) => (typeof value === 'string' ? value : '');
const list = (value: unknown) =>
	Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
const num = (value: unknown) => (typeof value === 'number' && value > 0 ? value : undefined);

/** A character object (from a script, or saved here) back into the form, to edit it. */
export function fieldsFromEntry(entry: HomebrewEntry): CharacterFields {
	// Any game's own type id (Werewolf's `werewolf`), not only Clocktower's.
	const team =
		typeof entry.team === 'string' && TYPE_ID.test(entry.team) ? entry.team : 'townsfolk';
	const [image = '', ...otherImages] = Array.isArray(entry.image)
		? list(entry.image)
		: [text(entry.image)];
	const fields: CharacterFields = {
		id: text(entry.id),
		name: text(entry.name),
		team,
		ability: text(entry.ability),
		flavor: text(entry.flavor),
		image,
		reminders: list(entry.reminders),
		remindersGlobal: list(entry.remindersGlobal),
		firstNightReminder: text(entry.firstNightReminder),
		otherNightReminder: text(entry.otherNightReminder)
	};
	if (otherImages.length) fields.otherImages = otherImages;
	const imageColour =
		entry.imageColour === undefined
			? undefined
			: parseImageColour(entry.imageColour, 'imageColour', new Issues());
	if (imageColour) fields.imageColour = imageColour;
	const firstNight = num(entry.firstNight);
	if (firstNight !== undefined) fields.firstNight = firstNight;
	const otherNight = num(entry.otherNight);
	if (otherNight !== undefined) fields.otherNight = otherNight;
	if (isRecord(entry.rules)) fields.rules = { ...entry.rules };
	const almanac = readAlmanac(entry.almanac);
	if (almanac) fields.almanac = almanac;
	const credit = readCredit(entry.credit);
	if (credit) fields.credit = credit;
	if (entry.ai === true) fields.ai = true;
	// Only kept when it differs from what the ability says, so editing the text still updates it.
	const setup = entry.setup === true;
	if (setup !== (bracketText(fields.ability) !== undefined)) fields.setup = setup;
	return fields;
}

export type CharacterProblem =
	| { kind: 'name-missing' }
	| { kind: 'ability-missing' }
	| { kind: 'id-invalid'; id: string }
	/** [setup] text the app cannot apply: build it with Add a setup change instead. */
	| { kind: 'setup-unread'; clause: string }
	/** Not an error: a script's own version replaces the official character. */
	| { kind: 'id-official'; id: string };

/** What stops the character being saved, or is worth knowing first. */
export function characterProblems(fields: CharacterFields, data?: GameData): CharacterProblem[] {
	const problems: CharacterProblem[] = [];
	if (!fields.name.trim()) problems.push({ kind: 'name-missing' });
	if (!fields.ability.trim()) problems.push({ kind: 'ability-missing' });
	const id = fieldsId(fields);
	if (fields.name.trim() && !CHARACTER_ID_PATTERN.test(id)) {
		problems.push({ kind: 'id-invalid', id });
	} else if (id && data?.byId.has(id)) {
		problems.push({ kind: 'id-official', id });
	}
	const byName = (name: string) =>
		data?.characters.find((c) => c.name.toLowerCase() === name.trim().toLowerCase())?.id;
	for (const clause of unreadSetupClauses(previewCharacter(fields), byName)) {
		problems.push({ kind: 'setup-unread', clause });
	}
	return problems;
}

/** Problems that stop saving (an official id only warns). */
export function blocksSaving(problems: readonly CharacterProblem[]): boolean {
	return problems.some((p) => p.kind !== 'id-official');
}

/**
 * The character as the app shows it, for the builder's preview, even before it has a name
 * or an ability (a saved one is read back by the script loader instead).
 */
export function previewCharacter(fields: CharacterFields): Character {
	const entry = characterEntry(fields);
	const character: Character = {
		id: (entry.id as string) || 'custom',
		name: fields.name.trim() as CharacterName,
		type: fields.team,
		ability: fields.ability.trim(),
		setup: changesSetup(fields),
		reminders: words(fields.reminders) as ReminderLabel[],
		remindersGlobal: words(fields.remindersGlobal) as ReminderLabel[],
		special: []
	};
	if (typeof entry.flavor === 'string') character.flavor = entry.flavor;
	if (entry.image !== undefined) character.image = entry.image as string | string[];
	if (fields.imageColour && character.image) character.imageColour = { ...fields.imageColour };
	if (typeof entry.firstNightReminder === 'string') {
		character.firstNightReminder = entry.firstNightReminder;
	}
	if (typeof entry.otherNightReminder === 'string') {
		character.otherNightReminder = entry.otherNightReminder;
	}
	if (typeof entry.firstNight === 'number') character.firstNight = entry.firstNight;
	if (typeof entry.otherNight === 'number') character.otherNight = entry.otherNight;
	if (fields.almanac) character.almanac = fields.almanac;
	if (fields.credit) character.credit = fields.credit;
	if (fields.ai) character.ai = true;
	// Only the rules it can read, as a script would load it (M58, P1).
	if (fields.rules) {
		const { rules } = readableRules(fields.rules, character.reminders);
		const parsed = parseCharacterRules(rules, 'rules', new Issues(), character.reminders);
		if (parsed && Object.keys(parsed).length) character.rules = parsed;
	}
	return character;
}

/**
 * A script's own character after the Storyteller changed it in the builder (M85): `entry` read
 * back as the script loader reads it, keeping the original's id (the game's seats and bag name
 * it) and its TPI `special` data, which the form has no field for. Undefined when it can't be
 * read.
 */
export function editedCharacter(original: Character, entry: HomebrewEntry): Character | undefined {
	const raw: Record<string, unknown> = { ...entry, id: original.id };
	if (original.special.length) raw.special = original.special;
	const character = parseCharacter(raw, original.id, new Issues(), {
		scriptFields: true
	});
	return character && withSpecialParts(character);
}
