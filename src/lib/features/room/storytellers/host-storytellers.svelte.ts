/**
 * The other Storytellers of this device's room (plan M237, core/sync/room-storytellers.ts): who
 * they are, and which of their devices tells the players' devices of the game. Small, as every
 * game's screens load it; what keeps one game the same on all of them is fetched once there are
 * two (shared-link.svelte.ts).
 */
import type { GameId, SeatId } from '#lib/core/model/index.ts';
import type { StorytellerEntry, StorytellersView } from '#lib/core/sync/room-storytellers.ts';
import type { ServerMessage } from '#lib/core/sync/room.ts';
import type { SharedGameMessage } from '#lib/core/sync/shared-game.ts';
import type { OpenGame } from '#lib/features/game/session.svelte.ts';
import type { Grimoire } from '#lib/features/grimoire/grimoire.svelte.ts';
import { playerSettings } from '#lib/features/player/player-settings.svelte.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { hostRoom, type StoredTogether } from '../host-storage.ts';
import type { RoomHost } from '../host.svelte.ts';
import { playerName } from '../room-memory.svelte.ts';
import type { SharedLink } from './shared-link.svelte.ts';

const ABOUT_THE_GAME = ['shared-game', 'shared-change', 'desk', 'share-wanted'];

export class HostStorytellers {
	/** Everyone who runs the room, in the order they came; empty until the room says. */
	list = $state.raw<readonly StorytellerEntry[]>([]);
	/** What keeps the game the same on every device, once it is fetched. */
	link = $state.raw<SharedLink>();
	/** The room has others; kept with it, so a page that opens again waits for the room's word. */
	#together = $state(false);
	#publishes = $state(false);
	/** The room has said what game they run since this device connected. */
	#settled = $state(false);
	#at: SeatId | undefined;
	#game: OpenGame | undefined;
	#board: Grimoire | undefined;
	#loading: Promise<SharedLink> | undefined;
	/** The game this device ran with others until it was taken off, or left. */
	#past: StoredTogether | undefined;
	readonly #host: RoomHost;

	constructor(host: RoomHost) {
		this.#host = host;
	}

	/**
	 * The room has the game, which several devices can have open: several Storytellers run it, or
	 * it has several towns (game-towns/host-towns.svelte.ts).
	 */
	get together(): boolean {
		return this.#together;
	}

	/** Those with the town this device has open; with one town, everyone. */
	get #inTown(): readonly StorytellerEntry[] {
		const { here } = this.#host.gameTowns;
		return here === undefined ? this.list : this.list.filter(({ town = 0 }) => town === here);
	}

	/** The others, not this device. */
	get others(): readonly StorytellerEntry[] {
		return this.list.filter((one) => !one.you);
	}

	/** This device knows the game as it is now, so what it does to it counts. */
	get ready(): boolean {
		return !this.#together || this.#settled;
	}

	/** This device tells the players' devices of the game: one does, as all of them have it. */
	get publishes(): boolean {
		return !this.#together || (this.#settled && this.#publishes);
	}

	/**
	 * What the game calls whoever runs it: this device's `own` name, or everyone's, "Morgan and
	 * Riley". Undefined when another device names them, or somebody's name is still to come.
	 */
	called(own: string): string | undefined {
		if (!this.#together) return own;
		const list = this.#inTown;
		const names = list.flatMap(({ name, you }) => (you && own) || name || []);
		if (!this.publishes || names.length < list.length) return undefined;
		return new Intl.ListFormat(undefined, { type: 'conjunction' }).format(names);
	}

	/** This device's Storyteller, as the room names them. */
	get me(): string | undefined {
		return this.list.find((one) => one.you)?.id ?? hostRoom.read()?.together?.me;
	}

	/** Comes back to a room that had others, or joins them. */
	restore(together: StoredTogether | undefined): void {
		this.#together = !!together;
		this.#past = undefined;
	}

	/** The game they run now is kept with the room; none once it is over. */
	runs(gameId: GameId | undefined): void {
		const stored = hostRoom.read();
		if (!stored?.together || stored.together.gameId === gameId) return;
		hostRoom.write({ ...stored, together: { me: this.me, gameId } });
	}

	/** The line to the room is open again, or another town is: the room says first what it has. */
	connected(): void {
		this.#settled = false;
	}

	/** The open game, and its board while that is on screen. */
	attach(game: OpenGame): void {
		if (this.#game === game) return;
		this.#game = game;
		this.#board = undefined;
		if (this.#past?.gameId === game.game.gameId) this.#dropNotes(game);
		this.link?.attach(game);
	}

	showBoard(board: Grimoire): void {
		this.#board = board;
		this.link?.showBoard(board);
	}

	/** The seat this Storyteller has open, which the others see ringed. */
	opened(seatId: SeatId | undefined): void {
		if (seatId === this.#at) return;
		this.#at = seatId;
		if (this.#together) this.#sayWhere();
	}

	/** Takes one of them off, or this device's own. False when the room can't be reached. */
	drop(id: string): boolean {
		return this.#host.send({ type: 'drop-storyteller', id });
	}

	/** True when the message was about the others. */
	receive(message: ServerMessage): boolean {
		if (message.type === 'storytellers') this.#who(message);
		else if (ABOUT_THE_GAME.includes(message.type))
			void this.#loaded().then((link) => link.receive(message as SharedGameMessage));
		else return false;
		return true;
	}

	/** The game they run, as this device joins them; undefined when they have none yet. */
	async arrives(hasGame: boolean): Promise<GameId | undefined> {
		return (await this.#loaded()).arrives(hasGame);
	}

	/** The room's game is known here, or there is none. */
	settle(): void {
		if (this.#settled) return;
		this.#settled = true;
		this.#host.resend();
	}

	/** This device runs the room no longer: what the others wrote to themselves goes from it. */
	left(): void {
		this.#past = hostRoom.read()?.together;
		this.#dropNotes(this.#game);
	}

	#dropNotes(open: OpenGame | undefined): void {
		const { me, gameId } = this.#past ?? {};
		if (!me || !gameId) return;
		void import('./others-notes.ts').then(({ dropOthersNotes }) =>
			dropOthersNotes(gameId, me, open)
		);
	}

	clear(): void {
		this.link?.stop();
		this.link = this.#loading = undefined;
		this.list = [];
		this.#together = this.#publishes = this.#settled = false;
	}

	#who({ list, publishes }: StorytellersView): void {
		const before = this.#together;
		this.#change(() => {
			this.list = list;
			this.#publishes = publishes;
			this.#together = list.length > 1 || this.#host.gameTowns.several;
		});
		if (this.#together !== before) {
			const stored = hostRoom.read();
			const together = this.#together ? { ...stored?.together, me: this.me } : undefined;
			if (stored) hostRoom.write({ ...stored, together });
			// Alone again: the game is this device's own, as it is.
			if (!this.#together) {
				this.#settled = false;
				this.link?.alone();
			}
		}
		if (!this.#together) return;
		const me = list.find((one) => one.you);
		const name = playerName.current.trim() || t('day.storyteller');
		const { avatar } = playerSettings.current;
		if (name !== me?.name || avatar !== me.avatar)
			this.#host.send({ type: 'storyteller-name', name, avatar });
		if (!before || (this.#at && !me?.at)) this.#sayWhere();
	}

	#sayWhere(): void {
		this.#host.send({ type: 'storyteller-at', ...(this.#at && { seatId: this.#at }) });
	}

	/** Tells the players' devices everything as this device becomes the one that does. */
	#change(change: () => void): void {
		const before = this.publishes;
		change();
		if (!before && this.publishes) this.#host.resend();
	}

	#loaded(): Promise<SharedLink> {
		return (this.#loading ??= import('./shared-link.svelte.ts').then(({ SharedLink }) => {
			const link = new SharedLink(this.#host);
			if (this.#game) link.attach(this.#game);
			if (this.#board) link.showBoard(this.#board);
			return (this.link = link);
		}));
	}
}
