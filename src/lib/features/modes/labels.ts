import { english } from '#lib/i18n/english.ts';
import type { PlainMessageKey } from '#lib/i18n/catalog.ts';
import { typeText } from '#lib/features/reference/game-words.svelte.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import * as PARTS from '#lib/core/data/parts/index.ts';

/** Each group's keys, its start written out so the build finds its words (`wording-by-module.ts`). */
const LABEL_KEYS = {
	part: (name: string) => `modes.part.${name}`,
	field: (name: string) => `modes.field.${name}`,
	kind: (name: string) => `modes.kind.${name}`,
	value: (name: string) => `modes.value.${name}`
};

/**
 * The label for a mode file's part, field, kind or value; a name with none shows as itself. A
 * part of the file's rules block (`rules.<part>`) shows as the part's own label, and a part of
 * the game (`game.<part>`) as that part's.
 */
export function modeLabel(group: keyof typeof LABEL_KEYS, name: string): string {
	if (group === 'part' && name.startsWith('rules.')) return rulesPartLabel(name.slice(6));
	if (group === 'part' && name.startsWith('game.')) return modeLabel('part', name.slice(5));
	const key = LABEL_KEYS[group](name);
	return key in english ? t(key as PlainMessageKey) : name;
}

/** A rules block part's own label (`data/parts/`), or its name when it has none. */
export function rulesPartLabel(name: string): string {
	return Object.hasOwn(PARTS, name) ? typeText(PARTS[name as keyof typeof PARTS].label) : name;
}

/**
 * A field's label where it sits: a name read differently in one part has its own label (the
 * pool's `count` is how many hidden extras, a town's `count` how many towns).
 */
export function fieldLabel(parent: string, name: string): string {
	const key = `modes.field.${parent}.${name}`;
	return key in english ? t(key as PlainMessageKey) : modeLabel('field', name);
}

/**
 * A value's label where it sits, as `fieldLabel`: the `highest` that wins a secret choice is a
 * number, and the one that wins a trick is a card.
 */
export function valueLabel(parent: string, field: string, value: string): string {
	const key = `modes.value.${parent}.${field}.${value}`;
	return key in english ? t(key as PlainMessageKey) : modeLabel('value', value);
}

/** Fields holding lists of character ids, shown as badges. */
export const CHARACTER_FIELDS: ReadonlySet<string> = new Set([
	'banned',
	'notChoosable',
	'inPlay',
	'onScript',
	'ruleCharacters',
	'characters',
	'together',
	'grants',
	'except'
]);

/** Number lists read as a sequence. */
export const SEQUENCE_FIELDS: ReadonlySet<string> = new Set(['offers', 'movesPerDay']);
