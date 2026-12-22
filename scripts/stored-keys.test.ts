import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { KEPT_BESIDE } from '../src/lib/features/game/sync/game-docs.ts';
import { STORED_KEYS, SYNC_TODO } from './lib/stored-keys.ts';

/** Every source file under `src`, tests left out. */
function sourceFiles(dir: string): string[] {
	return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
		const path = join(dir, entry.name);
		if (entry.isDirectory()) return sourceFiles(path);
		return /\.(ts|svelte)$/.test(entry.name) && !/\.(test|spec)\.ts$/.test(entry.name)
			? [path]
			: [];
	});
}

/** A line that is only a comment, or the inside of one. */
const COMMENT = /^\s*(\/\/|\/\*|\*|<!--)/;
/** A string or template literal that starts with the app's storage prefix. */
const LITERAL = /(['"`])(grim-games(?:[:.-][^'"`]*)?)\1/g;

/** Each storage key or database name the code writes, with `*` where it puts a value in. */
function keysInCode(): Map<string, string> {
	const found = new Map<string, string>();
	for (const file of sourceFiles('src')) {
		for (const line of readFileSync(file, 'utf8').split('\n')) {
			if (COMMENT.test(line)) continue;
			for (const match of line.matchAll(LITERAL)) {
				found.set(match[2].replace(/\$\{[^}]*\}/g, '*'), file);
			}
		}
	}
	return found;
}

describe('every stored key says whether it follows the account', () => {
	const inCode = keysInCode();

	it('names every key the code stores', () => {
		const missing = [...inCode]
			.filter(([key]) => !(key in STORED_KEYS) && !(key in SYNC_TODO))
			.map(([key, file]) => `${key} (${file})`);
		expect(missing, 'add each to STORED_KEYS in stored-keys.ts').toEqual([]);
	});

	it('names nothing the code no longer stores', () => {
		const stale = [...Object.keys(STORED_KEYS), ...Object.keys(SYNC_TODO)].filter(
			(key) => !inCode.has(key)
		);
		expect(stale, 'take these out of stored-keys.ts').toEqual([]);
	});

	it('sends everything a Storyteller keeps beside a game with the game', () => {
		// The player's own things in a game (`play:`) and what older builds left are not in it.
		const beside = Object.keys(STORED_KEYS).filter(
			(key) => STORED_KEYS[key].home === 'game' && !/^grim-games:(play:|upside-down:|\*)/.test(key)
		);
		expect(beside.toSorted()).toEqual(KEPT_BESIDE.map((part) => `grim-games:${part}*`).toSorted());
	});

	it('lists each key once', () => {
		expect(Object.keys(SYNC_TODO).filter((key) => key in STORED_KEYS)).toEqual([]);
	});
});
