/**
 * The sites an item's pictures load from (security review W2 A, Trevor 2026-12-18): scripts,
 * characters and collections keep picture links as the script world writes them, so an item's
 * page names each host before anyone adds it. A picture held in the file names none.
 */
import { isObject } from '#lib/core/data/validate.ts';

/** The fields that hold a picture: a character's `image`, a script's `logo` and `background`. */
const PICTURE_KEYS = new Set(['image', 'logo', 'background']);
/** A group of them, each under its own name: an election game's `pictures`. */
const PICTURE_GROUP = 'pictures';
/** Deep enough for a script's characters and their alignments; deeper is not a script. */
const MAX_DEPTH = 6;

function hostOf(value: unknown): string | undefined {
	if (typeof value !== 'string' || !value.startsWith('https://')) return undefined;
	try {
		return new URL(value).hostname.toLowerCase();
	} catch {
		return undefined;
	}
}

/** Each host the file's picture links name, in the order first found. */
export function pictureHosts(file: unknown): string[] {
	const hosts = new Set<string>();
	const add = (link: unknown) => {
		const host = hostOf(link);
		if (host) hosts.add(host);
	};
	const walk = (value: unknown, depth: number) => {
		if (depth > MAX_DEPTH) return;
		if (Array.isArray(value)) {
			for (const entry of value) walk(entry, depth + 1);
			return;
		}
		if (!isObject(value)) return;
		for (const [key, field] of Object.entries(value)) {
			if (PICTURE_KEYS.has(key)) {
				for (const link of Array.isArray(field) ? field : [field]) add(link);
			} else {
				if (key === PICTURE_GROUP && isObject(field)) Object.values(field).forEach(add);
				walk(field, depth + 1);
			}
		}
	};
	walk(file, 0);
	return [...hosts];
}
