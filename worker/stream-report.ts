/**
 * A live stream someone reported (privacy conditions, 11; hidden: test builds only): the Report
 * form names it by its room's code (reports-protocol.ts STREAM_CHAT), and an admin can end it from
 * Reports. Only the stream that was reported: a later one in the same room has another link.
 */
import { allowStreaming } from '../src/lib/core/stream/stream-rules.ts';
import { formatRoomCode, normaliseRoomCode } from '../src/lib/core/sync/room-code.ts';
import type { RoomState } from '../src/lib/core/sync/room.ts';
import type { Room } from './room.ts';
import { changeStream, linkOf, tellPages } from './room-stream.ts';
import { loadVoice, syncCall, type VoiceHost } from './room-voice.ts';

export interface StreamReportEnv {
	ROOMS: DurableObjectNamespace<Room>;
}

/** The room in what is kept of a reported stream. */
export const codeOf = (line: string) => line.split('-')[0];

/** Which stream of a room it is, without the link's whole hash. */
const markOf = (hash: string) => hash.slice(0, 16);

/** The room's stream now: which one it is and when it started. */
export interface ReportedStream {
	mark: string;
	/** Whoever streams it, by speaker id. */
	by: string;
	at: number;
}

/**
 * In the room: its stream, for a report. With `end`, that stream is over at once, and the room's
 * switch is off, so its Storyteller has to allow another; none when that one is over already.
 */
export async function streamForReport(
	host: VoiceHost,
	room: RoomState,
	end?: string
): Promise<ReportedStream | undefined> {
	const link = await linkOf(host.ctx.storage, room);
	if (!link) return undefined;
	const mark = markOf(link.hash);
	if (end !== undefined) {
		if (mark !== end) return undefined;
		await changeStream(host, room, (state) => allowStreaming(state, false));
		await tellPages(host.ctx, room, await loadVoice(host.ctx));
		await syncCall(host, room);
	}
	return { mark, by: link.by, at: link.at };
}

/**
 * What is kept of a reported stream, and what the admins see: its room and when it started, in
 * UTC; who streams it is found from their account (report-about.ts). None when no such room is being streamed.
 */
export async function reportedStream(
	env: StreamReportEnv,
	code: string
): Promise<{ line: string; text: string } | undefined> {
	if (normaliseRoomCode(code) !== code) return undefined;
	const stream = await env.ROOMS.get(env.ROOMS.idFromName(code)).reportedStream();
	if (!stream) return undefined;
	const since = `${new Date(stream.at).toISOString().slice(0, 16).replace('T', ' ')} UTC`;
	return { line: `${code}-${stream.mark}`, text: `${formatRoomCode(code)}, ${since}` };
}

/** Ends a reported stream; false when it is over already, or is on another site. */
export async function endReportedStream(env: StreamReportEnv, line: string): Promise<boolean> {
	const [code, mark] = line.split('-');
	if (normaliseRoomCode(code) !== code || !mark) return false;
	return !!(await env.ROOMS.get(env.ROOMS.idFromName(code)).reportedStream(mark));
}
