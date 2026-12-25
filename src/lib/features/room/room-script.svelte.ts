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
import { lookForNewerBuild } from './newer-build.ts';

const sameScript = (a: LoadedScript, b: LoadedScript) =>
	JSON.stringify(scriptToJson(a)) === JSON.stringify(scriptToJson(b));

let followed = $state.raw<{ code: string; script: LoadedScript }>();

/**
 * The script room `code` sent this phone, once it has (plan J1, Trevor 2026-10-22): a join
 * screen shows nothing from the device, such as the last script used, until then.
 */
export function roomScript(code: string | undefined): LoadedScript | undefined {
	return code && followed?.code === code ? followed.script : undefined;
}

/** Its characters as this device's reader sees them. */
export function roomCharacters(code: string | undefined): Character[] | undefined {
	const script = roomScript(code);
	return script && shownScript(script).characters;
}

/**
 * Stops showing room `code`'s script on its join screen: this device is out of the room (closed,
 * or the Storyteller removed it), so the game closes on it (Trevor, 2026-10-31: "we should
 * actually kick them out of the game").
 */
export function unfollowRoom(code: string): void {
	if (followed?.code === code) followed = undefined;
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
		followed = { code, script: current };
		return current;
	}
	if (keep) await chooseScript(loaded, { kind: 'share' });
	else useScriptForSession(loaded, { kind: 'share' });
	followed = { code, script: loaded };
	return loaded;
}
