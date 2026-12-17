/**
 * The tests files of the games the app bundles (`*.tests.json` beside each game's data in
 * src/lib/core/data/), and the scripts they play on. Never imported by app code, so no tests
 * file reaches the app's build.
 */
import {
	collectionScriptKey,
	collectionScripts,
	loadScript,
	SCRIPT_COLLECTIONS,
	toScript
} from '#lib/core/data/index.ts';
import { committedGameData } from '../committed-data.ts';
import type { ItemTestContext } from './run.ts';

/** Every bundled tests file, by its path from the repo root. */
export const BUNDLED_TESTS: Record<string, unknown> = import.meta.glob(
	'/src/lib/core/data/**/*.tests.json',
	{ eager: true, import: 'default' }
);

/** The script a tests file names, loaded with the committed game data. */
export function bundledContext(scriptId: string): ItemTestContext {
	const found = SCRIPT_COLLECTIONS.flatMap(collectionScripts).find(
		(s) => collectionScriptKey(s) === scriptId
	);
	if (!found) throw new Error(`no bundled script "${scriptId}"`);
	const data = committedGameData();
	const loaded = loadScript(found.json, data);
	if (!loaded.script) throw new Error(`the script "${scriptId}" did not load`);
	return {
		script: toScript(loaded.script),
		data,
		problems: loaded.problems.map((p) => p.message)
	};
}
