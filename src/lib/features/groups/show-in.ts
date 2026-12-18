import { readParsed, writeStored } from '#lib/ui/stored.ts';

/**
 * The groups New game last showed a game in (plan M116), so the next game starts with the
 * same switches on. Only group codes: a group left since then is simply not offered.
 */
const KEY = 'grimbinder-show-in-groups';

export function readShowIn(): string[] {
	return readParsed(KEY, (raw) =>
		Array.isArray(raw) ? raw.filter((c): c is string => typeof c === 'string') : []
	);
}

export function writeShowIn(codes: string[]): void {
	writeStored(KEY, codes);
}
