import { MAX_STORYTELLERS } from '#lib/core/sync/room-storytellers.ts';
import type { RoomHost } from '../host.svelte.ts';

/** Whether another Storyteller can be asked to run the room now. */
export const addsStoryteller = ({ status, storytellers }: RoomHost): boolean =>
	status === 'open' && storytellers.list.length < MAX_STORYTELLERS;
