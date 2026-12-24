/** Where the Realtime SFU streams each microphone of a call being recorded (room-transcriber.ts). */
import type { TranscribeRoomEnv } from '../room-transcribe.ts';

const STREAM = /^\/api\/transcribe\/([0-9a-f]{64})\/[0-9a-f]{64}$/;

export async function handleTranscribe(
	request: Request,
	env: TranscribeRoomEnv,
	url: URL
): Promise<Response | undefined> {
	const stream = STREAM.exec(url.pathname);
	if (!stream) return undefined;
	if (!env.ROOM_TRANSCRIBERS) return new Response('Not found', { status: 404 });
	return env.ROOM_TRANSCRIBERS.get(env.ROOM_TRANSCRIBERS.idFromName(stream[1])).fetch(request);
}
