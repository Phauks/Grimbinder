import RoomRow from './RoomRow.svelte';
import { dropRoom, releaseRoom, useRoom } from './room-connection.ts';

/**
 * What JoinPanel needs once a phone goes into a room. The page brings it (`joining`), as Home only
 * ever shows the code form and shouldn't download it.
 */
export const joinRoom = {
	RoomRow,
	useRoom,
	releaseRoom,
	dropRoom
};
