import type { Alignment, Script } from '#lib/core/data/index.ts';
import type { GameId } from '#lib/core/model/index.ts';
import type { PublicCorner, PublicLook } from '#lib/core/sync/public-projection.ts';
import { NO_PLACES, picturePlaces, type PicturePlaces } from '#lib/core/sync/grimoire-pictures.ts';
import { seatChanges } from '#lib/core/sync/room-seating.ts';
import { scriptToSend, type ClientMessage } from '#lib/core/sync/room.ts';
import { seatRoles } from '#lib/core/sync/seat-roles.ts';
import { seatLayouts } from '#lib/features/board/device-notes.ts';
import { gameSettings } from '#lib/features/game-settings/game-settings.svelte.ts';
import type { OpenGame } from '#lib/features/game/session.svelte.ts';
import { drawnLayout, parseSeatLayout, spotsPlaced } from '#lib/ui/seating/seat-layout.ts';
import { BoardLook } from './board-look.svelte.ts';
import type { BoardNotes } from './board-notes.ts';
import { followOffers } from './host-offers.svelte.ts';
import type { RoomHost } from './host.svelte.ts';
import { publishedTable, type Published } from './player-nominations.svelte.ts';
import { needsRedrawing, redrawn } from './room-script-pictures.ts';
import { rolesMessage, type SentRoles } from './roles-shown.svelte.ts';
import { tableState } from './table-state.svelte.ts';

/**
 * The game on the Storyteller's board as the room's devices are told it: its public table,
 * script, seats and each player's own character on every change, and how it ended.
 */
export class HostTable {
	game: OpenGame | undefined;
	/** What #published holds, for the grimoire sent to other devices to follow; only #publish writes it. */
	published = $state.raw<Published>();
	/** The game that is over (End game), with how, as phones are told. */
	ended = $state.raw<{ gameId: GameId; winner?: Alignment; reason?: string }>();
	/** The open board's look and shape, for every shared grim. */
	readonly board = new BoardLook();
	#corner = $state<{ gameId: string; corner: PublicCorner }>(); // For phones' corners (showCorner).
	#published: Published | undefined;
	#script: Script | undefined;
	/** The game's script as it was when `#script` was last made from it, as text. */
	#following: string | undefined;
	/** Where the room's script has each picture, for every shared grim to leave them out. */
	places = $state.raw<PicturePlaces>(NO_PLACES);
	#roles: SentRoles | undefined;
	#choosing = false;
	#ended:
		{ gameId: GameId; ended: { winner?: Alignment; reason?: string } | undefined } | undefined;
	#result: { gameId: GameId; result: string } | undefined;
	#stopWatching: (() => void) | undefined;
	/**
	 * The game on the board while it goes on, by its id; null while that hasn't begun or is over,
	 * and undefined with none there.
	 */
	get goesOn(): string | null | undefined {
		if (!this.#published) return undefined;
		const { gameId, state } = this.#published;
		const over = this.#ended?.gameId === gameId && !!this.#ended.ended;
		return state.now && state.now.kind !== 'setup' && !over ? gameId : null;
	}
	/** Names the room the Workshop items the game uses again (host-offers.svelte.ts). */
	#resendNeeds = (): void => {};
	#host: RoomHost;

	constructor(host: RoomHost) {
		this.#host = host;
	}

	/** Tells the room of `game` on every change, in place of the last one. */
	follow(game: OpenGame, notes?: () => BoardNotes): void {
		const host = this.#host;
		this.#stopWatching?.();
		this.game = game;
		gameSettings.hosted = game.game.gameId;
		this.#stopWatching = $effect.root(() => {
			// The whole grimoire, for Grim view while anyone has it, an admin or a transfer.
			$effect(() => host.grimoire.follow(game, notes));
			$effect(() => {
				// Where the board draws the seats, so phones draw the town the same way (plan J13).
				const layout = notes ? parseSeatLayout(notes().layout) : seatLayouts.read(game.game.gameId);
				const corner = this.#corner?.gameId === game.game.gameId ? this.#corner.corner : undefined;
				// Phones draw no room map yet: a seat with a spot goes where its spot is.
				const { aspect } = this.board.aspectOf(game.game.gameId);
				const { seating } = game.game;
				const state = tableState(
					host,
					game.game,
					game.characters,
					{
						...spotsPlaced(
							drawnLayout(layout, seating, { width: aspect ?? 0, height: 1 }),
							seating
						),
						...(aspect !== undefined ? { aspect } : {})
					},
					corner,
					game.session.log
				);
				this.#publish(publishedTable(game, state));
			});
			// Each seat's own character, for its own phone, while players may see theirs.
			$effect(() => {
				const gameId = game.game.gameId;
				const show = host.rolesShown.gameId === gameId;
				const seatOf = (id: string) => host.members.find((m) => m.memberId === id)?.seatId;
				const open = show ? [] : host.seatLooks.open(gameId, seatOf);
				const all = show || open.length ? seatRoles(game.game, game.characters) : {};
				const roles = show
					? all
					: Object.fromEntries(open.flatMap((id) => (all[id] ? [[id, all[id]]] : [])));
				const next = { gameId, show, roles, open, until: show ? host.rolesShown.until : undefined };
				if (JSON.stringify(next) === JSON.stringify(this.#roles)) return;
				this.#roles = next;
				this.sendRoles();
			});
			$effect(() => {
				// Phones sit where their name is on the board (no seat picking, Trevor 2026-10-26).
				if (host.status !== 'open' || !host.storytellers.publishes) return;
				const seats = game.game.seating.map((id) => game.game.seats[id]);
				const here = (id: string) => host.isHere(id);
				const atGame = (id: string) => here(id) || host.away.includes(id);
				for (const change of seatChanges(host.members, seats, here, atGame)) {
					host.send(
						change.seatId
							? { type: 'seat', memberId: change.memberId, seatId: change.seatId }
							: { type: 'unseat', memberId: change.memberId }
					);
				}
			});
			$effect(() => {
				const script = $state.snapshot(game.game.script) as Script;
				const text = JSON.stringify(script);
				if (text === this.#following) return;
				this.#following = text;
				if (!needsRedrawing(script)) return this.#sendScript(script, script);
				void redrawn(script).then((ready) => {
					// Another script, or another game, may have come meanwhile.
					if (this.#following === text) this.#sendScript(script, ready);
				});
			});
			// The character art and Workshop items offered to the phones (host-offers.svelte.ts).
			this.#resendNeeds = followOffers(
				() => game.game,
				() => (host.status === 'open' ? host.code : undefined),
				(message) => this.#tell(message),
				(clock) => (this.board.clock = clock)
			);
		});
	}

	/** Sends the game's `script` as `ready`, its pictures drawn for other devices. */
	#sendScript(script: Script, ready: Script): void {
		this.#script = scriptToSend(ready);
		this.places = picturePlaces(script, this.#script);
		this.#tell({ type: 'script', script: this.#script });
	}

	/** Tells the room, from the one device that does when several Storytellers run the game. */
	#tell(message: ClientMessage): boolean {
		return this.#host.storytellers.publishes && this.#host.send(message);
	}

	/** The board's corner now (corner-lines.ts), for each phone's grim too (Trevor, 2026-10-24). */
	showCorner(gameId: string, corner: PublicCorner): void {
		const shown = { gameId, corner: $state.snapshot(corner) as PublicCorner };
		if (JSON.stringify(shown) !== JSON.stringify(this.#corner)) this.#corner = shown;
	}

	/**
	 * The board's background as it shows now, so the players' grim, Public Town and Grim view
	 * draw the town on the same one, whatever each device's own settings (Trevor, 2026-10-26).
	 */
	showLook(gameId: string, look: PublicLook, picture?: Blob): void {
		this.board.show(gameId, look, picture, this.#host.code);
	}

	/** The board's look, while it is this game's (showLook). */
	lookOf(gameId: string): { look?: PublicLook } {
		return this.board.lookOf(gameId, this.#host.code);
	}

	/**
	 * The board's shape as it shows now (width ÷ height, boardAspect), so every shared grim
	 * keeps each seat at the board's place round the ring (Trevor, 2026-10-27).
	 */
	showAspect(gameId: string, aspect: number | undefined): void {
		this.board.showAspect(gameId, aspect);
	}

	/**
	 * Phones show the Storyteller is choosing the next script while New game is open, once
	 * the game on the table is over (or before there is one), never in the middle of one.
	 */
	setChoosing(on: boolean): void {
		const between =
			!this.#published || (this.#ended?.gameId === this.#published.gameId && !!this.#ended.ended);
		if (on && !between) return;
		this.#choosing = on;
		this.#host.send({ type: 'choosing', on });
	}

	/**
	 * Tells the room the game is over (End game), or running again (`undefined`, Reopen). The
	 * room stays open, so its phones see the end; kept and sent again after a reconnect.
	 */
	setEnded(gameId: GameId, ended: { winner?: Alignment; reason?: string } | undefined): void {
		this.#ended = { gameId, ended };
		this.ended = ended ? { gameId, ...ended } : undefined;
		// Reopen takes the shared grimoire back (the room drops it too).
		if (!ended && this.#host.grimoire.revealed?.gameId === gameId)
			this.#host.grimoire.revealed = undefined;
		// and its result, which a new End game shares again.
		if (!ended && this.#result?.gameId === gameId) this.#result = undefined;
		this.#sendEnded();
	}

	/**
	 * The ended game's name-free result page (plan R4, game-result.ts), for phones to share;
	 * it goes with the game-over, now and after a reconnect.
	 */
	setResult(gameId: GameId, result: string): void {
		this.#result = { gameId, result };
		this.#sendEnded();
	}

	#sendEnded(): void {
		if (!this.#ended || this.#ended.gameId !== this.#published?.gameId) return;
		const { gameId, ended } = this.#ended;
		// Away as the others went on: the room's word comes first.
		if (!this.#host.storytellers.ready) return;
		const result = this.#result?.gameId === gameId ? { result: this.#result.result } : {};
		this.#host.send(
			ended ? { type: 'game-over', gameId, ...ended, ...result } : { type: 'reopen-game', gameId }
		);
	}

	/** Each seat's own character, for its own phone. */
	sendRoles(): void {
		const roles = this.#roles;
		// Sent after the game's public state, which the room checks the seats against.
		if (!roles || roles.gameId !== this.#published?.gameId) return;
		this.#tell(rolesMessage(roles));
	}

	#publish(published: Published): void {
		// The board's notes change with every reminder moved; the table only when it does.
		if (JSON.stringify(published) === JSON.stringify(this.#published)) return;
		this.#published = published;
		this.published = published;
		this.#host.resend();
	}

	/** Each of several Storytellers' devices knows how the game ended. */
	resendEnded(): void {
		if (this.#ended?.ended) this.#sendEnded();
	}

	/** Tells a room that is back, or new, the whole table again. */
	resend(): void {
		if (this.#published) this.#host.send({ type: 'publish', ...this.#published });
		this.sendRoles();
		this.#sendEnded();
		if (this.#choosing) this.#host.send({ type: 'choosing', on: true });
		if (this.#script) this.#host.send({ type: 'script', script: this.#script });
		this.#resendNeeds();
	}

	/** The room is gone: a new one is told nobody's character until they are shown again. */
	forgetRoles(): void {
		this.#roles = undefined;
	}

	/** Lets go of the game, so the room is never told of it again. */
	clear(): void {
		this.#stopWatching?.();
		gameSettings.hosted = undefined;
		this.game = this.#published = this.published = this.#script = this.#roles = undefined;
		this.#ended = this.#result = this.ended = this.#following = undefined;
	}
}
