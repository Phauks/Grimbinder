import type { LobbyPerson } from '#lib/core/sync/room-lobby.ts';
import { SAMPLE_ROOM_CODE } from '#lib/core/sync/room-code.ts';
import { inSampleFrame } from '#lib/features/room/host-storage.ts';
import { idOf } from './sample-people.ts';

export interface SampleRoom {
	code: string;
	people: readonly LobbyPerson[];
}

/**
 * The Room as the Features page and the tour show it (plan M223): people waiting round the table
 * and a code to join by, as their frame never opens a real room. None outside that frame.
 */
export function sampleRoom(): SampleRoom | undefined {
	if (!inSampleFrame()) return undefined;
	return {
		code: SAMPLE_ROOM_CODE,
		people: ['Ana', 'Ben', 'Cat', 'Dev', 'Eve'].map((name) => ({ id: idOf(name), name }))
	};
}
