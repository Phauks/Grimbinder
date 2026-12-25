/** The layered background the Storyteller's board shows, on every other grim in the room. */
import { readRoomBackground, roomBackgroundPath } from '#lib/core/sync/room-background.ts';
import { LoadedRoomFile } from '#lib/features/room/loaded-room-file.svelte.ts';

export const roomBackground = new LoadedRoomFile(roomBackgroundPath, readRoomBackground);
