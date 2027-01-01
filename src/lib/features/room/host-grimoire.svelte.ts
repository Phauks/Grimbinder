import {
	DEFAULT_SHARE_CHOICES as GRIM_CHOICES,
	sharedSave,
	toSavedGame,
	type SavedGame,
	type ShareChoices
} from '#lib/core/engine/index.ts';
import type { GameId } from '#lib/core/model/index.ts';
import { seatPictures } from '#lib/core/sync/room-pictures.ts';
import { grimoireToSend } from '#lib/core/sync/grimoire-pictures.ts';
import {
	MAX_GRIMOIRE_BYTES,
	MAX_WHOLE_GAME_BYTES,
	type SharedGrimoire
} from '#lib/core/sync/room.ts';
import { watchedParts } from '#lib/core/sync/watched-table.ts';
import { stageTimer } from '#lib/core/sync/slow-stage.ts';
import { liveDayTimer } from '#lib/features/day/day-timer.svelte.ts';
import type { OpenGame } from '#lib/features/game/session.svelte.ts';
import { gameSettings } from '#lib/features/game-settings/game-settings.svelte.ts';
import { storedNotes, type BoardNotes } from './board-notes.ts';
import { hostRoom } from './host-storage.ts';
import type { RoomHost } from './host.svelte.ts';
import { tellStandIn } from './stand-in-told.ts';

/** Changes are gathered for this long before the grimoire is sent to Grim view again. */
const DELAY_MS = 300;

/**
 * What whoever the players choose gets of a game played in an evening: all of it but the
 * Storyteller's own notes, which nobody needs to run it. A slow game's go too, as they were told
 * when they allowed it.
 */
const FOR_STAND_IN: ShareChoices = {
	history: true,
	seatNotes: false,
	gameNotes: false,
	bluffs: true
};

/** The grimoire as each of those who may get it does. */
interface Made {
	whole: SharedGrimoire;
	shared: SharedGrimoire;
	standIn?: SharedGrimoire;
}

/**
 * The grimoire itself, which only leaves this device for those who may see it: members the
 * Storyteller gave Grim view, everyone once the final one is shared, the device a Room transfer
 * brings the game to, and an admin watching.
 */
export class HostGrimoire {
	/**
	 * Members the Storyteller gave Grim view (Trevor, 2026-11-16: a switch per person on
	 * Players), and what of the game goes to them (`ShareChoices`, as Share grim's).
	 */
	viewers = $state.raw<readonly string[]>([]);
	choices = $state.raw<ShareChoices>(GRIM_CHOICES);
	tooLarge = $state(false); // Too large to send to Grim view.
	watchers = $state(0); // Phones with Grim view connected now (Trevor, 2026-10-20).
	toTransfer = $state(false); // It goes to the room: a Room transfer brings the game.
	/** It goes to the room, for whoever the players choose while the Storyteller is away. */
	#forStandIn = false;
	/**
	 * An admin is watching from Live games (plan J31): the whole grimoire goes to the room,
	 * but nothing on this device says so, and the room keeps no copy.
	 */
	#wanted = $state(false);
	#made: Made | undefined;
	#timer: ReturnType<typeof setTimeout> | undefined;
	#host: RoomHost;

	constructor(host: RoomHost) {
		this.#host = host;
	}

	/**
	 * Gives one member Grim view, sending `choices` of the game to everyone who has it, or
	 * takes it away (Trevor, 2026-11-16: a switch per person on Players). False when offline.
	 */
	setViewer(memberId: string, on: boolean, choices?: ShareChoices): boolean {
		const others = this.viewers.filter((id) => id !== memberId);
		const members = on ? [...others, memberId] : others;
		if (!this.#host.send({ type: 'grim-viewers', members })) return false;
		this.viewers = members;
		if (choices) this.setChoices(choices);
		return true;
	}

	/**
	 * The final grimoire the room's phones were sent (Share grim, R5), for the player view too,
	 * and what went with it, for changing that live (Trevor, 2026-11-16, option B).
	 */
	revealed = $state.raw<{ gameId: string; grimoire: SharedGrimoire; choices: ShareChoices }>();

	/**
	 * Share grim (R5): sends the whole grimoire to the room's phones once the game is over.
	 * False when it is too large or the room is offline. `choices` picks what else goes
	 * (`sharedSave`; Trevor, 2026-11-15: "we don't always want to share everything").
	 */
	reveal(game: OpenGame, choices: ShareChoices, notes?: BoardNotes): boolean {
		const gameId = game.game.gameId;
		const grimoire = this.shared(game, choices, notes);
		const message = { type: 'reveal', gameId, grimoire: this.#sent(grimoire) } as const;
		if (JSON.stringify(message).length > MAX_GRIMOIRE_BYTES) return false;
		if (!this.#host.send(message)) return false;
		this.revealed = { gameId, grimoire, choices };
		return true;
	}

	/** The Grimoire for another device to draw, with only what `choices` lets through. */
	shared({ session, game }: OpenGame, choices: ShareChoices, notes?: BoardNotes) {
		const saved = sharedSave(toSavedGame(session, Date.now()), choices);
		return this.drawn(game.gameId, saved, notes ?? storedNotes(game.gameId));
	}

	/**
	 * Stops sharing the final grimoire (Trevor, 2026-11-16, option B: "allow for letting more or
	 * less"): the room drops it and its phones stop showing it. False when offline.
	 */
	unreveal(gameId: GameId): boolean {
		if (!this.#host.send({ type: 'unreveal', gameId })) return false;
		if (this.revealed?.gameId === gameId) this.revealed = undefined;
		return true;
	}

	/** Changes what goes to everyone with Grim view, sent at once, and remembers it. */
	setChoices(choices: ShareChoices): void {
		this.choices = choices;
		const stored = hostRoom.read();
		if (stored) hostRoom.write({ ...stored, grimChoices: choices });
	}

	/** A grimoire drawn on another device: the game, its notes, look and shape, and watchedParts. */
	drawn(gameId: string, saved: SavedGame, notes: BoardNotes): SharedGrimoire {
		const { table, members } = this.#host;
		const state = table.published?.gameId === gameId ? table.published.state : undefined;
		const over = table.ended?.gameId === gameId ? table.ended : undefined;
		return {
			saved: saved as unknown as Record<string, unknown>,
			...notes,
			...table.lookOf(gameId),
			...table.board.aspectOf(gameId),
			...watchedParts(seatPictures(members), state, over)
		};
	}

	/** A grimoire as players' devices are sent it: they have the script's pictures already. */
	#sent(grimoire: SharedGrimoire): SharedGrimoire {
		return grimoireToSend(grimoire, this.#host.table.places);
	}

	/** Sends `game`'s grimoire again as it changes, while anyone may see it; runs in an effect. */
	follow(game: OpenGame, notes?: () => BoardNotes): void {
		const { gameId } = game.game;
		this.#forStandIn = this.#mayBeRun(gameId);
		if (!this.viewers.length && !this.#wanted && !this.toTransfer && !this.#forStandIn) return;
		const saved = toSavedGame(game.session, Date.now());
		const board = notes?.() ?? storedNotes(gameId);
		const { stage } = this.#host.phase;
		const timer = stage ? stageTimer(stage) : liveDayTimer.shared;
		const slow = !!gameSettings.of(gameId).slow;
		this.#queue({
			...(this.#forStandIn && {
				standIn: this.drawn(gameId, slow ? saved : sharedSave(saved, FOR_STAND_IN), board)
			}),
			whole: { ...this.drawn(gameId, saved, board), timer },
			shared: this.#sent({ ...this.drawn(gameId, sharedSave(saved, this.choices), board), timer })
		});
	}

	/**
	 * Whether someone may run this game while the Storyteller is away: a slow game they allowed it
	 * for, or one going on online now. Never one played at a table, whose grimoire stays here.
	 */
	#mayBeRun(gameId: GameId): boolean {
		const { slow, standIn, narrated } = gameSettings.of(gameId);
		if (slow) return !!slow.standIn;
		const { online, table } = this.#host;
		if (!standIn || narrated || online !== true || table.ended?.gameId === gameId) return false;
		tellStandIn();
		return true;
	}

	/** The room says whether an admin is watching. */
	setWanted(on: boolean): void {
		this.#wanted = on;
		// After a reconnect it may already be on, with the grimoire made: send it again.
		if (on) this.send();
	}

	#queue(made: Made): void {
		this.#made = made;
		clearTimeout(this.#timer);
		this.#timer = setTimeout(() => this.send(), DELAY_MS);
	}

	send(): void {
		if (!this.#made || !this.#host.storytellers.publishes) return;
		const fits = (m: unknown, most: number) => JSON.stringify(m).length <= most;
		const { standIn } = this.#made;
		if (standIn) {
			const kept = { type: 'stand-in-grimoire', grimoire: standIn } as const;
			if (fits(kept, MAX_WHOLE_GAME_BYTES)) this.#host.send(kept);
		}
		if (this.#wanted || this.toTransfer) {
			const whole = { type: 'grimoire', grimoire: this.#made.whole } as const;
			if (fits(whole, MAX_WHOLE_GAME_BYTES)) this.#host.send(whole);
		}
		if (!this.viewers.length) return;
		const shared = { type: 'grim-view', grimoire: this.#made.shared } as const;
		// Said only for Grim view: an admin's watching shows nowhere here.
		this.tooLarge = !fits(shared, MAX_GRIMOIRE_BYTES);
		if (!this.tooLarge) this.#host.send(shared);
	}

	/** The room is gone, and everyone who could see the grimoire with it. */
	clear(): void {
		this.watchers = 0;
		this.viewers = [];
		this.revealed = undefined;
		this.toTransfer = this.#wanted = this.#forStandIn = false;
		this.#made = undefined;
		clearTimeout(this.#timer);
	}
}
