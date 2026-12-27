/** Turning off every camera in a call at once, as its people could each turn on again. */
import type { RoomState } from '../src/lib/core/sync/room.ts';
import { loadSfu, SFU_KEY, syncCall, type VoiceHost } from './room-voice.ts';
import { serial } from './room-voice-queue.ts';

export async function restCameras(host: VoiceHost, room: RoomState): Promise<void> {
	await serial(host.ctx, async () => {
		const state = await loadSfu(host.ctx);
		for (const pub of Object.values(state.pubs)) pub.cameraOff = true;
		await host.ctx.storage.put(SFU_KEY, state);
	});
	await syncCall(host, room);
}
