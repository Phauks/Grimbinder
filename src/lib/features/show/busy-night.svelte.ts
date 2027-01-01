import type { SeatId } from '#lib/core/model/index.ts';
import { gameSettings } from '#lib/features/game-settings/game-settings.svelte.ts';
import { roomHost } from '#lib/features/room/host.svelte.ts';
import { gameCallOf } from '#lib/features/voice/game-call.svelte.ts';

type Questions = typeof import('./busy-questions.ts');

/** The questions and their words, downloaded only for a game that keeps its table busy. */
let questions = $state.raw<Questions>();

/**
 * Keep everyone busy (plan M236; Trevor, 2026-12-31): in a game round one table, nobody closes
 * their eyes. When the Storyteller asks or tells one player something on their device, every other
 * device gets a card of the same shape at the same moment (busy-questions.ts). This is the switch
 * and how the cards stand; NightSend gives them out. Create it in a component's setup.
 */
export class BusyNight {
	readonly #host = roomHost();
	readonly #call = gameCallOf();
	readonly #gameId: () => string;

	constructor(gameId: () => string) {
		this.#gameId = gameId;
		// Ahead of the first card. A failure here says nothing: giving one asks again.
		$effect(() => {
			if (this.on) this.withQuestions(() => {}).catch(() => {});
		});
	}

	/**
	 * Runs `give` with the questions, at once when they are here. Without them it doesn't run: a
	 * card that only one player got would show who is acting.
	 */
	async withQuestions(give: (questions: Questions) => void): Promise<void> {
		questions ??= await import('./busy-questions.ts');
		give(questions);
	}

	/** Players round a table, on devices of their own: not in a call, nor over several days. */
	readonly offered = $derived.by(
		() =>
			(!!this.#host.code || this.#host.framed) &&
			!this.#call?.main?.on &&
			!gameSettings.of(this.#gameId()).slow
	);
	readonly on = $derived.by(() => this.offered && !!gameSettings.of(this.#gameId()).busyNight);

	set(on: boolean): void {
		gameSettings.set(this.#gameId(), { busyNight: on || undefined });
		if (!on) this.#host.nightInfo.stopBusy();
	}

	/** The players with a device in the room. */
	readonly devices: readonly SeatId[] = $derived.by(() =>
		this.#host.members.flatMap((m) => m.seatId ?? [])
	);

	/** The cards last given out, and whom the table waits for. */
	get round() {
		return this.#host.nightInfo.round;
	}
}
