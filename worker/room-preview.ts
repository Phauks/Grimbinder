/** What the join screen sees of a room before joining it (worker/room.ts, plain HTTP). */
import { rulesetOf } from '../src/lib/core/data/ruleset/index.ts';
import { normaliseRoomCode } from '../src/lib/core/sync/room-code.ts';
import {
	isRemovedProbe,
	REMOVED_PROBE_HEADER,
	roomPreview,
	type RoomState,
	type ScriptView
} from '../src/lib/core/sync/room.ts';
import { joinTerms } from './room-listing.ts';
import { restingFor } from './room-rest.ts';
import { streamerOf } from './room-stream.ts';

export async function previewResponse(
	storage: DurableObjectStorage,
	request: Request,
	open: RoomState | undefined
): Promise<Response> {
	const code = normaliseRoomCode(new URL(request.url).pathname.split('/').pop() ?? '') ?? '';
	const probe = request.headers.get(REMOVED_PROBE_HEADER);
	const room = open ?? (await restingFor(storage, code, probe));
	const script = room && (await storage.get<ScriptView>('script'));
	// A removed phone is told so as it types the code (plan J37, Trevor 2026-10-31).
	const removed = !!room && (await isRemovedProbe(room, code, probe));
	const joinRules = room && (await joinTerms(storage, room));
	const preview = roomPreview(room, script?.script, removed, joinRules);
	const streamedBy = room && (await streamerOf(storage, room));
	return Response.json(streamedBy !== undefined ? { ...preview, streamedBy } : preview);
}

/**
 * The game this room plays, for its link's preview (link-preview.ts): a game's own name, or the
 * id of one the app brings; neither before a game is chosen. Undefined with no room open.
 */
export async function linkGame(
	storage: DurableObjectStorage,
	room: RoomState | undefined
): Promise<{ id?: string; name?: string } | undefined> {
	if (!room) return undefined;
	if (room.party) return room.party.file ? { name: room.party.file.name } : { id: room.party.kind };
	const script = await storage.get<ScriptView>('script');
	return script ? { name: rulesetOf(script.script).name } : {};
}
