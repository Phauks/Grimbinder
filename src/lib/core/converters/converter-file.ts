/**
 * A converter (Trevor, 2026-12-24: "a workshop item that allows converting Botc scripts to our
 * botc replacement"; "New class?"): a list of pairs, a character of one game and the character it
 * becomes in another, so a script of the first game can be played in the second. It is only
 * names: the game it converts to is an item of its own, which the Workshop item needs.
 */
import { normaliseCharacterId } from '#lib/core/data/parse.ts';
import { isObject } from '#lib/core/data/validate.ts';

export const CONVERTER_KIND = 'converter';
export const CONVERTER_FORMAT = 1;
export const MAX_CONVERTER_NAME = 60;
export const MAX_CONVERTER_AUTHOR = 60;
export const MAX_CONVERTER_ABOUT = 600;
/** The most pairs one holds: more than any game's characters. */
export const MAX_PAIRS = 1000;

export interface ConverterFile {
	kind: typeof CONVERTER_KIND;
	format: typeof CONVERTER_FORMAT;
	id: string;
	name: string;
	author?: string;
	about?: string;
	/** The game its scripts are for, by name. */
	from: string;
	/** That game's id, for its characters and to convert back to it. */
	fromId?: string;
	/** The game they become scripts of: its file's id, and its name. */
	to: { id: string; name: string };
	/** Each character's id in the first game, with its id in the second. */
	pairs: Record<string, string>;
}

export type ConverterProblem =
	'not-converter' | 'other-format' | 'no-id' | 'no-name' | 'too-long' | 'bad-game' | 'bad-pairs';

export type ConverterRead =
	{ ok: true; converter: ConverterFile } | { ok: false; problem: ConverterProblem; where?: string };

const ID = /^[a-z0-9][a-z0-9-]{0,59}$/;
const CHARACTER_ID = /^[a-z0-9_-]{1,60}$/;

const fail = (problem: ConverterProblem, where?: string): ConverterRead => ({
	ok: false,
	problem,
	...(where ? { where } : {})
});

/** Whether parsed JSON says it is a converter (of any format), so Import can route it. */
export const isConverterFile = (json: unknown): boolean =>
	isObject(json) && json.kind === CONVERTER_KIND;

/** `value` as text of 1 to `max` characters; undefined when it is empty, too long or not text. */
function words(value: unknown, max: number): string | undefined {
	const text = typeof value === 'string' ? value.trim() : '';
	return text && text.length <= max ? text : undefined;
}

/** A converter file, cleaned up, or what is wrong with it. */
export function readConverterFile(raw: unknown): ConverterRead {
	if (!isObject(raw) || raw.kind !== CONVERTER_KIND) return fail('not-converter');
	if (raw.format !== CONVERTER_FORMAT) return fail('other-format');
	if (typeof raw.id !== 'string' || !ID.test(raw.id)) return fail('no-id');
	const name = words(raw.name, MAX_CONVERTER_NAME);
	if (!name) return fail('no-name');
	const author = words(raw.author, MAX_CONVERTER_AUTHOR);
	if (raw.author !== undefined && !author) return fail('too-long', 'author');
	const about = words(raw.about, MAX_CONVERTER_ABOUT);
	if (raw.about !== undefined && !about) return fail('too-long', 'about');
	const from = words(raw.from, MAX_CONVERTER_NAME);
	if (!from) return fail('bad-game', 'from');
	const { to, fromId } = raw;
	if (fromId !== undefined && (typeof fromId !== 'string' || !ID.test(fromId)))
		return fail('bad-game', 'fromId');
	const toName = isObject(to) ? words(to.name, MAX_CONVERTER_NAME) : undefined;
	if (!isObject(to) || typeof to.id !== 'string' || !ID.test(to.id) || !toName)
		return fail('bad-game', 'to');
	if (!isObject(raw.pairs)) return fail('bad-pairs', 'pairs');
	const entries = Object.entries(raw.pairs);
	if (entries.length === 0 || entries.length > MAX_PAIRS) return fail('bad-pairs', 'pairs');
	const pairs: Record<string, string> = {};
	for (const [old, becomes] of entries) {
		const id = normaliseCharacterId(old);
		if (!CHARACTER_ID.test(id) || typeof becomes !== 'string' || !CHARACTER_ID.test(becomes))
			return fail('bad-pairs', `pairs.${old}`);
		pairs[id] = becomes;
	}
	return {
		ok: true,
		converter: {
			kind: CONVERTER_KIND,
			format: CONVERTER_FORMAT,
			id: raw.id,
			name,
			...(author ? { author } : {}),
			...(about ? { about } : {}),
			from,
			...(fromId ? { fromId } : {}),
			to: { id: to.id, name: toName },
			pairs
		}
	};
}
