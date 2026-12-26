/**
 * What a custom character's maker says about it besides its ability: an almanac, and who made
 * it. Neither is in TPI's schema (which allows extra keys), so both are app extensions. They are
 * plain text, shown as written and never read as HTML.
 */
import { creditsInFile } from './credits.ts';
import type { CharacterAlmanac, CharacterCredit } from './types.ts';
import { isObject } from './validate.ts';

/** The almanac's sections, in the order people read them. */
export const ALMANAC_SECTIONS = ['overview', 'howToRun', 'examples', 'tips'] as const;
export type AlmanacSection = (typeof ALMANAC_SECTIONS)[number];

export const ALMANAC_SECTION_MAX = 4000;
export const CREDIT_BY_MAX = 100;
export const CREDIT_ART_MAX = 500;
const PAGE_MAX = 500;

const text = (value: unknown, max: number): string =>
	typeof value === 'string' ? value.trim().slice(0, max).trim() : '';

/** An https address, or '' when `value` isn't one. */
function page(value: unknown): string {
	const link = text(value, PAGE_MAX);
	try {
		return new URL(link).protocol === 'https:' ? link : '';
	} catch {
		return '';
	}
}

/** The sections of `raw` that hold text; undefined when none does. */
export function readAlmanac(raw: unknown): CharacterAlmanac | undefined {
	if (!isObject(raw)) return undefined;
	const out: CharacterAlmanac = {};
	for (const key of ALMANAC_SECTIONS) {
		const said = text(raw[key], ALMANAC_SECTION_MAX);
		if (said) out[key] = said;
	}
	return Object.keys(out).length ? out : undefined;
}

export function readCredit(raw: unknown): CharacterCredit | undefined {
	if (!isObject(raw)) return undefined;
	const out: CharacterCredit = {};
	const by = text(raw.by, CREDIT_BY_MAX);
	const art = text(raw.art, CREDIT_ART_MAX);
	const from = page(raw.page);
	if (by) out.by = by;
	if (art) out.art = art;
	if (from) out.page = from;
	const people = creditsInFile(raw.people);
	if (people.length) out.people = people;
	return Object.keys(out).length ? out : undefined;
}
