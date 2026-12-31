/** The script in a room: what the room takes from the Storyteller's device and passes on. */
import type { Script } from '#lib/core/data/index.ts';
import { readItemLanguages } from '#lib/core/workshop/languages/item-languages.ts';
import { scriptForPhone } from './own-files.ts';

/**
 * The largest script a room takes (Trevor, 2026-12-31: "should have parity, all users should get
 * same files"): twice what Import does, since a browser that can't write WebP redraws a script's
 * pictures as larger PNGs. One stored value holds it (Cloudflare allows 8 MB).
 */
export const MAX_SCRIPT_BYTES = 4_000_000;

/**
 * A light shape check of a script from the Storyteller's device: the room only stores and
 * relays it, and each phone loads it through its own script loader.
 */
export function isScript(value: unknown): value is Script {
	if (typeof value !== 'object' || value === null) return false;
	const { entries } = value as { entries?: unknown };
	return (
		Array.isArray(entries) &&
		entries.every(
			(e) =>
				typeof e === 'object' &&
				e !== null &&
				((e.kind === 'official' && typeof e.id === 'string') ||
					(e.kind === 'custom' && typeof e.character === 'object' && e.character !== null))
		)
	);
}

/**
 * A script as the room passes it on: its languages are read whole here, or left out when any
 * part of them is wrong, so each device can show them as they come.
 */
export function relayedScript(script: Script): Script {
	const { languages, ...rest } = script;
	const read = readItemLanguages(languages);
	return read ? { ...rest, languages: read } : rest;
}

/**
 * A script the Storyteller's device sends: without its languages when they don't fit, and then
 * without its pictures, so players never go without the script itself.
 */
export function scriptToSend(script: Script): Script {
	// Room for the message around it.
	const fits = (s: Script) => JSON.stringify(s).length < MAX_SCRIPT_BYTES - 1024;
	if (fits(script)) return script;
	const rest = { ...script };
	delete rest.languages;
	return fits(rest) ? rest : scriptForPhone(rest, false);
}
