import { describe, expect, it } from 'vitest';
import { collectionScripts, SCRIPT_COLLECTIONS } from './script-collections.ts';

// Trevor, 2026-12-18: "Collection was missing names for scripts". A script BotC Scripts
// publishes without a `_meta` gets one with the site's name and author, as a script loaded
// from the site does, so New game's list and preview name it.
describe('collection scripts', () => {
	const scripts = SCRIPT_COLLECTIONS.flatMap(collectionScripts);
	it.each(scripts.map((s) => [String(s.scriptId), s] as const))('%s has a name', (_, script) => {
		const meta = script.json.find(
			(e): e is { id: string; name?: unknown } =>
				typeof e === 'object' && e !== null && (e as { id?: unknown }).id === '_meta'
		);
		expect(typeof meta?.name === 'string' && meta.name.trim().length > 0).toBe(true);
	});
});
