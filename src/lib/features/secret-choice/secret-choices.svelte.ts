/**
 * The Storyteller's side of a secret choice (Trevor, 2027-01-01): starts one, chooses for whoever
 * was handed this device, and says what came of it. The room keeps it while there is one
 * (`RoomHost.secretChoice`); with no room, or none that answers, this device does.
 */
import type { Game } from '#lib/core/model/index.ts';
import {
	choose,
	playAgain,
	setWinners,
	told,
	type SecretRound,
	type SecretStakes
} from '#lib/core/secret-choice/round.ts';
import {
	STORYTELLER_CHOOSES,
	type Chooser,
	type SecretChoiceRule
} from '#lib/core/secret-choice/types.ts';
import type { SecretChoiceHostView } from '#lib/core/sync/room.ts';
import { roomHost } from '#lib/features/room/host.svelte.ts';

/** The day it is of a game: one left going as the next starts is over. */
const dayOf = (game: Game) => `${game.gameId}:${game.pastDays.length}`;

class SecretChoices {
	#local = $state.raw<{ round: SecretRound; day: string; seats: readonly string[] }>();

	/** The one going on in `game`. */
	of(game: Game): SecretChoiceHostView | undefined {
		const local = this.#local;
		if (local?.day === dayOf(game)) {
			const { stakes } = local.round;
			return { ...told(local.round), ...(stakes ? { stakes } : {}) };
		}
		const host = roomHost();
		return host.table.game?.game.gameId === game.gameId ? host.secretChoice : undefined;
	}

	/** Whether `chooser` has a device of their own here now to choose on. */
	hasDevice(chooser: Chooser): boolean {
		if (this.#local || chooser === STORYTELLER_CHOOSES) return false;
		const { members, present } = roomHost();
		return members.some((m) => m.seatId === chooser && (!present || present.includes(m.memberId)));
	}

	start(
		game: Game,
		rule: SecretChoiceRule,
		choosers: readonly Chooser[],
		stakes?: SecretStakes
	): void {
		const id = crypto.randomUUID();
		const one = { id, rule, choosers: [...choosers], ...(stakes ? { stakes } : {}) };
		this.#local = undefined;
		const host = roomHost();
		const inRoom = host.table.game?.game.gameId === game.gameId;
		if (inRoom && host.send({ type: 'secret-choice', ...one })) return;
		this.#local = {
			round: { ...one, round: 1, picks: {} },
			day: dayOf(game),
			seats: game.seating
		};
	}

	pickFor(view: SecretChoiceHostView, chooser: Chooser, pick: string): void {
		const { id, round } = view;
		if (this.#change((now, seats) => choose(now, chooser, pick, seats))) return;
		roomHost().send({ type: 'secret-pick-for', id, round, chooser, pick });
	}

	setWinner({ id }: SecretChoiceHostView, winners: Chooser[]): void {
		if (this.#change((now) => setWinners(now, winners))) return;
		roomHost().send({ type: 'secret-winner', id, winners });
	}

	again({ id }: SecretChoiceHostView): void {
		if (this.#change(playAgain)) return;
		roomHost().send({ type: 'secret-again', id });
	}

	close({ id }: SecretChoiceHostView): void {
		if (this.#local) this.#local = undefined;
		else roomHost().send({ type: 'close-secret-choice', id });
	}

	#change(step: (now: SecretRound, seats: readonly string[]) => SecretRound): boolean {
		const local = this.#local;
		if (!local) return false;
		this.#local = { ...local, round: step(local.round, local.seats) };
		return true;
	}
}

export const secretChoices = new SecretChoices();
