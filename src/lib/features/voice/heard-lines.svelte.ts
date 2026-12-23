/**
 * The Transcript's lines on this device (core/transcribe/transcript.ts), in memory only: they
 * outlive one game screen giving way to another, and are gone when its owner leaves the room or
 * comes to another, when a new game starts, when the signed-in person changes, and when the app
 * closes. Nothing here is stored, sent, copied or shown on a Town screen (the privacy page says
 * the same).
 */
import { account } from '#lib/features/account/account.svelte.ts';
import { addLine, type HeardLine } from '#lib/core/transcribe/transcript.ts';

class HeardLines {
	lines = $state.raw<readonly HeardLine[]>([]);
	/** The room and the game they were said in; the game is unknown until the room tells it. */
	#room: string | undefined;
	#game: string | undefined;

	/** This device is in `room`, with `game` on its table: whether another of either starts afresh. */
	follow(room: string, game: string | undefined): boolean {
		const newRoom = room !== this.#room;
		const afresh = newRoom || (!!game && game !== this.#game);
		if (afresh) this.lines = [];
		this.#game = game ?? (newRoom ? undefined : this.#game);
		this.#room = room;
		return afresh;
	}

	/** A line heard in `room`; not one that comes just after leaving it. */
	add(room: string, line: HeardLine): void {
		if (room === this.#room) this.lines = addLine(this.lines, line);
	}

	/** The signed-in person changed: what the one before heard isn't theirs to read. */
	clear(): void {
		this.lines = [];
	}

	/** Its owner left `room`, or it closed. */
	leave(room: string | undefined): void {
		if (room !== this.#room) return;
		this.lines = [];
		this.#room = this.#game = undefined;
	}
}

export const heardLines = new HeardLines();

account.onChange(() => heardLines.clear());
