/** What a word game's setup gets when it is played on each player's own device. */
export interface RoomSetup<S> {
	/** Who joined the room, as they are seated. */
	players: readonly string[];
	/** Why it can't start beyond its setup, such as a room that didn't open. */
	problem?: string;
	onstart: (setup: S) => void;
}
