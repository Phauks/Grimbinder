/** What a table's scripts need of the file they came in, apart from the Lua that runs them. */
import type { Size } from '../../open-table/pieces.ts';
import { objects, type Json } from '../save-json.ts';

/** Only the device that runs the room ever has it. */
export interface ScriptSource {
	/** The file itself. */
	json: Json;
	size: Size;
	/** Where the middle of its own table is on ours. */
	origin: { x: number; y: number };
	/** Its far side is at the bottom of ours. */
	far?: boolean;
}

function* everyObject(json: Json): Generator<Json> {
	for (const object of [...objects(json.ObjectStates), ...objects(json.ContainedObjects)]) {
		yield object;
		yield* everyObject(object);
	}
}

/** Whether a table has any script at all; most have none. */
export const hasScripts = (json: Json): boolean =>
	[json, ...everyObject(json)].some(
		({ LuaScript }) => typeof LuaScript === 'string' && LuaScript.trim() !== ''
	);
