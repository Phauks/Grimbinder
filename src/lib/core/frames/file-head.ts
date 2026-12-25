/** What a laurel file and a laurel motion file both start with: their id, name and words. */
import { isObject } from '#lib/core/data/validate.ts';

/** The most characters in a name or an author, and in the words about it. */
export const MAX_FRAME_NAME = 60;
export const MAX_FRAME_ABOUT = 2000;
const FILE_ID = /^[a-z0-9][a-z0-9-]{0,59}$/;

export interface FileHead {
	id: string;
	name: string;
	author?: string;
	about?: string;
}

export type HeadProblem = 'other-format' | 'no-id' | 'no-name' | 'too-long';
export type HeadRead =
	{ ok: true; head: FileHead } | { ok: false; problem: HeadProblem; where?: string };

function text(raw: unknown, max: number): string | undefined | false {
	if (raw === undefined) return undefined;
	if (typeof raw !== 'string') return false;
	const trimmed = raw.trim();
	if (trimmed.length > max) return false;
	return trimmed || undefined;
}

/** Whether parsed JSON says it is a `kind` file (of any format). */
export const isKindOfFile = (json: unknown, kind: string): json is Record<string, unknown> =>
	isObject(json) && json.kind === kind;

export function readFileHead(json: Record<string, unknown>, format: number): HeadRead {
	if (json.format !== format) return { ok: false, problem: 'other-format' };
	if (typeof json.id !== 'string' || !FILE_ID.test(json.id)) return { ok: false, problem: 'no-id' };
	const name = text(json.name, MAX_FRAME_NAME);
	if (name === false) return { ok: false, problem: 'too-long', where: 'name' };
	if (!name) return { ok: false, problem: 'no-name' };
	const author = text(json.author, MAX_FRAME_NAME);
	if (author === false) return { ok: false, problem: 'too-long', where: 'author' };
	const about = text(json.about, MAX_FRAME_ABOUT);
	if (about === false) return { ok: false, problem: 'too-long', where: 'about' };
	return {
		ok: true,
		head: { id: json.id, name, ...(author ? { author } : {}), ...(about ? { about } : {}) }
	};
}
