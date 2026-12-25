import { withRoomHost } from './host-later.ts';

let holders = 0;

/** Says what is so once the room's code has loaded: it may all be closed again by then. */
const tell = () => void withRoomHost((host) => host.table.setChoosing(holders > 0));

/**
 * The room's phones see the Storyteller choosing the next game (plan R1) while New game or the
 * room vote is open. Both can be open at once (the vote over the board's New game sheet), so
 * the room hears "done" only when the last of them closes. Returns the release.
 */
export function holdChoosing(): () => void {
	holders++;
	// Before the room has opened too: the room vote opens one, which then says so at once.
	tell();
	let held = true;
	return () => {
		if (!held) return;
		held = false;
		holders--;
		if (holders === 0) tell();
	};
}
