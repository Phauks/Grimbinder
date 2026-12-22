/**
 * What waits for the open room to know the Storyteller's account and to have the game: New
 * game's Show in (M119), which lists the room by its code and the script's name.
 */
import type { OpenGame } from '#lib/features/game/session.svelte.ts';

export class HostLinked {
	/** The room has answered this device as its host, so it knows the Storyteller's account. */
	viewed = false;
	#waiting: ((room: string, title: string) => void)[] = [];

	add(run: (room: string, title: string) => void): void {
		this.#waiting.push(run);
	}

	/** Runs what waits, once the room has answered and both are known. */
	run(code: string | undefined, game: OpenGame | undefined): void {
		if (!this.viewed || !code || !game) return;
		const title = game.game.script.meta?.name ?? '';
		for (const run of this.#waiting.splice(0)) run(code, title);
	}
}
