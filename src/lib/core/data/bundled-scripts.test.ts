import { describe, expect, it } from 'vitest';
import { committedGameData } from '#lib/core/testing/committed-data.ts';
import { bundledScript, bundledScriptKey } from './bundled-scripts.ts';
import {
	collectionScriptKey,
	collectionScripts,
	SCRIPT_COLLECTIONS
} from './script-collections.ts';
import { loadScript, scriptToJson } from './script.ts';

const data = committedGameData();

describe('bundled scripts', () => {
	it('finds every collection script by its key, and its key by its JSON or a saved copy', () => {
		for (const script of SCRIPT_COLLECTIONS.flatMap(collectionScripts)) {
			const key = collectionScriptKey(script);
			expect(bundledScript(key)?.json).toEqual(script.json);
			expect(bundledScriptKey(script.json, data)).toBe(key);
			// A saved script is kept as loaded: defaults added, keys reordered.
			const saved = scriptToJson(loadScript(script.json, data).script!);
			expect(bundledScriptKey(saved, data)).toBe(key);
		}
	});

	it('knows no other script, an edited copy included', () => {
		expect(bundledScript('no-such-script')).toBeUndefined();
		expect(bundledScriptKey(['washerwoman', 'imp'], data)).toBeUndefined();
		const game = bundledScript('ultimate-werewolf')!;
		expect(bundledScriptKey(game.json.slice(0, -1), data)).toBeUndefined();
	});
});
