/** What a table's scripts need of the file they came in, apart from the Lua that runs them. */
import type { Size } from '../../open-table/pieces.ts';
import { objects, type Json } from '../save-json.ts';
import type { RoomPicture } from '../../open-table/table-pictures.ts';

/** Only the device that runs the room ever has it. */
export interface ScriptSource {
	/** The file itself. */
	json: Json;
	size: Size;
	/** Where the middle of its own table is on ours. */
	origin: { x: number; y: number };
	/** Its far side is at the bottom of ours. */
	far?: boolean;
	/** The pictures of its screens that are in the room: each one's file there, by its link. */
	pictures?: Record<string, string>;
	/** Those of its pieces, by `PictureCopy.key`, for a piece the scripts make of the same ones. */
	copies?: Record<string, RoomPicture>;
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
