import type { GamePhase, PlayersPhase } from '#lib/core/rules/game-phase.ts';
import type { ClientMessage } from '#lib/core/sync/room.ts';
import type { SlowStage } from '#lib/core/sync/slow-stage.ts';
import { keepTown, keptTown, type TownDay } from '#lib/features/day/timer-store.ts';

/** Where the open board's game is up to, as players see it: the phase, and Back to town. */
export class HostPhase {
	/** Where the open board's game is up to (show): players see it, and the day's timer. */
	#phase = $state.raw<{ gameId: string; phase: GamePhase }>();
	#town = $state.raw(keptTown()); // Back to town's day, Town till over, a reload included.
	/** A slow game's day or night, on the room's clock (plan M198); none in any other game. */
	stage = $state.raw<SlowStage>();
	/** Asks whether to end it now (EndStageConfirm, on the board). */
	askEnd = $state(false);
	#send: (message: ClientMessage) => boolean;

	constructor(send: (message: ClientMessage) => boolean) {
		this.#send = send;
	}

	/**
	 * Where the open board's game is up to, or nothing once it has ended (Trevor, 2026-10-26):
	 * players' phones show it as their status line, with the day timer during the day.
	 */
	show(gameId: string, phase: GamePhase | undefined): void {
		if (!phase) {
			if (this.#phase?.gameId === gameId) this.#phase = undefined;
			return;
		}
		const next = { gameId, phase: $state.snapshot(phase) as GamePhase };
		if (JSON.stringify(next) !== JSON.stringify(this.#phase)) this.#phase = next;
	}

	/** Ends the slow game's day or night at `endsAt` instead; false when the room can't be reached. */
	endStageAt(endsAt: number): boolean {
		return this.#send({ type: 'stage-ends', endsAt });
	}

	/** The board's phase, with a day called Back to town shown as Town (plan J29). */
	forPlayers(gameId: string): PlayersPhase | undefined {
		const phase = this.#phase?.gameId === gameId ? this.#phase.phase : undefined;
		if (phase?.kind !== 'day') return phase;
		const town = this.#town?.gameId === gameId && this.#town.number === phase.number;
		return town ? { kind: 'town', number: phase.number } : phase;
	}

	/** The day called Back to town, of this device's game. */
	get town(): TownDay | undefined {
		return this.#town;
	}

	/** Another Storyteller called Back to town. */
	townCalled(day: TownDay): void {
		this.#town = keepTown(day);
	}

	/** Calls every player back to town (plan U2) with `sound`; false when the room can't be reached. */
	callTown(sound?: string): boolean {
		const sent = this.#send({ type: 'call-town', ...(sound ? { sound } : {}) });
		// The rest of the day is Town on players' phones (Trevor, 2026-10-26).
		const day = this.#phase?.phase;
		if (sent && day?.kind === 'day')
			this.#town = keepTown({ gameId: this.#phase!.gameId, number: day.number });
		return sent;
	}
}
