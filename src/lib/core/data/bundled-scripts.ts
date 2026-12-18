/**
 * The scripts built into the app (`script-collections.ts`), found by key or by their JSON. A
 * share link can name one by its key, as `#e=` names an edition, since every phone carries the
 * same collections (Trevor, 2026-12-17: "assume all ppl on latest version"). An offline code for
 * Classic Mafia is then a short link, not the whole script.
 */
import {
	collectionScriptKey,
	collectionScripts,
	SCRIPT_COLLECTIONS,
	type CollectionScript
} from './script-collections.ts';
import { loadScript, scriptToJson } from './script.ts';
import type { GameData } from './game-data.ts';

/** Every bundled script once, by key (a script can sit in two collections). */
function bundled(): Map<string, CollectionScript> {
	const all = new Map<string, CollectionScript>();
	for (const script of SCRIPT_COLLECTIONS.flatMap(collectionScripts)) {
		const key = collectionScriptKey(script);
		if (!all.has(key)) all.set(key, script);
	}
	return all;
}

/** The bundled script with this key (`collectionScriptKey`), if the app has one. */
export function bundledScript(key: string): CollectionScript | undefined {
	return bundled().get(key);
}

/**
 * A script as the app keeps it once loaded (`scriptToJson`), with its object keys sorted, so a
 * saved copy and the bundled file read the same. Undefined when it doesn't load.
 */
function loadedForm(json: unknown, data: GameData): string | undefined {
	const script = loadScript(json, data).script;
	if (!script) return undefined;
	return JSON.stringify(scriptToJson(script), (_, value: unknown) =>
		value && typeof value === 'object' && !Array.isArray(value)
			? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)))
			: value
	);
}

const keysByForm = new WeakMap<GameData, Map<string, string>>();

/**
 * The key of the bundled script this is, as loaded, whether the bundled file itself or a saved
 * copy of it; undefined for any other script, an edited copy included, which travels whole.
 */
export function bundledScriptKey(json: unknown, data: GameData): string | undefined {
	let byForm = keysByForm.get(data);
	if (!byForm) {
		byForm = new Map();
		for (const [key, script] of bundled()) {
			const form = loadedForm(script.json, data);
			if (form && !byForm.has(form)) byForm.set(form, key);
		}
		keysByForm.set(data, byForm);
	}
	const form = loadedForm(json, data);
	return form ? byForm.get(form) : undefined;
}
