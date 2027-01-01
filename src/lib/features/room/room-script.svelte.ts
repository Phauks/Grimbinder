/**
 * Makes the script a room sends the phone's current script, so /play shows the game's
 * script as soon as the phone joins, before anyone has a seat.
 */
import {
	fromScript,
	scriptToJson,
	type Character,
	type LoadedScript,
	type Script
} from '#lib/core/data/index.ts';
import { loadOfficialData } from '#lib/features/characters/game-data.svelte.ts';
import {
	chooseScript,
	currentScript,
	restoreScripts,
	useScriptForSession
} from '#lib/features/scripts/current-script.svelte.ts';
import { shownScript } from '#lib/features/scripts/shown-script.ts';
import { followedScript, roomScript } from './followed-script.svelte.ts';
import { lookForNewerBuild } from './newer-build.ts';

const sameScript = (a: LoadedScript, b: LoadedScript) =>
	JSON.stringify(scriptToJson(a)) === JSON.stringify(scriptToJson(b));

/** Its characters as this device's reader sees them. */
export function roomCharacters(code: string | undefined): Character[] | undefined {
	const script = roomScript(code);
	return script && shownScript(script).characters;
}

/**
 * Loads `script`, sent by room `code`, and makes it current, unless it already is. It is saved
 * to the Library only when `keep`: a script with nothing new in it, or one its player added.
 */
export async function followRoomScript(
	script: Script,
	code: string,
	keep = true
): Promise<LoadedScript | undefined> {
	const [data] = await Promise.all([loadOfficialData(), restoreScripts()]);
	const { script: loaded, missing } = fromScript(script, data);
	// Characters this build doesn't know yet come from the Storyteller's newer build.
	if (missing.length) lookForNewerBuild();
	if (loaded.characters.length === 0) return undefined;
	const current = currentScript.current;
	if (current && sameScript(current, loaded)) {
		followedScript.set(code, current);
		return current;
	}
	if (keep) await chooseScript(loaded, { kind: 'share' });
	else useScriptForSession(loaded, { kind: 'share' });
	followedScript.set(code, loaded);
	return loaded;
}
