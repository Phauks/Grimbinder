/**
 * What the file guide says of one kind of Workshop item (Trevor, 2026-12-22: every kind people
 * may upload "has proper documentation, kind of like an API info page"): every object its file
 * holds, field by field, its limits and a whole file to start from.
 *
 * A guide can't drift from the reader it describes: `rows` takes a row for every field of the
 * type the reader gives back, so a new field fails the type check until it is described, a
 * limit is the reader's own constant, and `file-guide.test.ts` reads every example with
 * `checkSharedFile` and takes each field away in turn.
 */
import { MAX_PICTURE_SIDE, PICTURE_TYPES } from '#lib/core/art/picture-size.ts';
import type { GuideObject } from '#lib/core/modes/guide-objects.ts';
import type { GuideField } from '#lib/core/modes/guide-fields.ts';

export type { GuideField, GuideObject };

/** One fact beside the guide: "Sounds", "1 to 50". */
export interface GuideLimit {
	name: string;
	value: string;
}

export interface FileGuide {
	/** What an item of this kind is, in one line. */
	about: string;
	/** What the fields alone don't say, a paragraph each. */
	notes: readonly string[];
	limits: readonly GuideLimit[];
	/** Every object in the file, outermost first. */
	objects: readonly GuideObject[];
	/** A whole file that reads as it is. */
	example: unknown;
}

/** Types of picture or recording a file may hold: "PNG, JPEG or WebP". */
export function typeList(types: Readonly<Record<string, string>>): string {
	const names = [...new Set(Object.values(types))];
	return `${names.slice(0, -1).join(', ')} or ${names.at(-1)}`;
}

/** What every guide of a kind that holds pictures says of them. */
export const PICTURE_LIMIT: GuideLimit = {
	name: 'Pictures',
	value: `${typeList(PICTURE_TYPES)}, ${MAX_PICTURE_SIDE} pixels a side at most`
};

/** Whether `T` may leave `K` out. */
type MayLeaveOut<T, K extends keyof T> = Record<never, never> extends Pick<T, K> ? true : false;

/** One field's row: `optional` exactly where the type says so. */
type Row<T, K extends keyof T> = {
	type: string;
	about: string;
	values?: readonly string[];
} & (MayLeaveOut<T, K> extends true ? { optional: true } : { optional?: never });

/** The rows of an object of type `T`: one for each of its fields, no more and no fewer. */
export function rows<T extends object>(fields: { [K in keyof T]-?: Row<T, K> }): GuideField[] {
	return Object.entries(
		fields as Record<string, Omit<GuideField, 'name' | 'required'> & { optional?: true }>
	).map(([name, { optional, ...rest }]) => ({ name, required: !optional, ...rest }));
}

/** An object of the file at `path` (`''` for the file itself). */
export const one = (path: string, about: string, fields: GuideField[]): GuideObject => ({
	path,
	holds: 'object',
	about,
	fields,
	kinds: []
});

/** A list of objects at `path`. */
export const many = (path: string, about: string, fields: GuideField[]): GuideObject => ({
	path,
	holds: 'list',
	about,
	fields,
	kinds: []
});

/** Fields several kinds write the same way. */
export const kindRow = (kind: string) => ({ type: 'text', about: `Always "${kind}".` });
export const formatRow = (format: number) => ({
	type: 'number',
	about: `Always ${format}. It changes only when old files can no longer be read as they are.`
});
export const ID_ROW = {
	type: 'id',
	about:
		'Lower-case letters, digits and hyphens, 60 at most. Adding a file with the id of one you have replaces it.'
};
export const nameRow = (max: number) => ({
	type: 'text',
	about: `What people see it called, ${max} characters at most.`
});
export const authorRow = (max: number) => ({
	type: 'text',
	optional: true as const,
	about: `Who made it, ${max} characters at most.`
});
export const aboutRow = (max: number) => ({
	type: 'text',
	optional: true as const,
	about: `A description, ${max} characters at most.`
});
export const GAME_ROW = {
	type: 'game id',
	about:
		'The game it is for, by the id of its Workshop item, the end of its page’s address, such as 8jp6ct4jc3 for Werewolf.'
};

/** The smallest picture there is, so the example file stays short. */
export const DOT =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
