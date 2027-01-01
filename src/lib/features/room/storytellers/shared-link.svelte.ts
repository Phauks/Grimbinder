/**
 * Keeps the open game the same on every Storyteller's device (plan M237): its log through the
 * room's order of changes (core/sync/shared-game.ts), and what is kept beside it
 * (core/sync/shared-desk.ts). Changes show here at once. Offline they wait, and are made again on
 * what the others did meanwhile. Fetched once a room has two Storytellers.
 */
import { goto } from '$app/navigation';
import { resolve } from '$app/paths';
import { page } from '$app/state';
import { untrack } from 'svelte';
import {
	SAVED_GAME_VERSION,
	toSavedGame,
	openSession,
	type Command,
	type GameLog,
	type LogEntry
} from '#lib/core/engine/index.ts';
import type { GameId } from '#lib/core/model/index.ts';
import { SharedDesk, type Desk, type DeskValue } from '#lib/core/sync/shared-desk.ts';
import {
	marked,
	SharedGame,
	type Clash,
	type SharedGameMessage
} from '#lib/core/sync/shared-game.ts';
import { endedGames } from '#lib/features/board/game-progress.ts';
import { gameStore } from '#lib/features/game/game-store.ts';
import type { OpenGame } from '#lib/features/game/session.svelte.ts';
import { Grimoire } from '#lib/features/grimoire/grimoire.svelte.ts';
import { leaveWithoutAsking } from '#lib/features/shell/shell.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { toast } from '#lib/ui/primitives/toaster.ts';
import { hostRoom } from '../host-storage.ts';
import type { RoomHost } from '../host.svelte.ts';
import { lookForNewerBuild } from '../newer-build.ts';
import { playerName } from '../room-memory.svelte.ts';
import { deskParts } from './desk-parts.ts';

/** How long a device that joins waits for the game the others run. */
const ARRIVES_MS = 15_000;

type Shared = Extract<SharedGameMessage, { type: 'shared-game' }>;

const same = (a: LogEntry | undefined, b: LogEntry | undefined) =>
	JSON.stringify(a) === JSON.stringify(b);

/** What `mine` has on top of `theirs`, or undefined when they went different ways. */
function onTop(mine: GameLog, theirs: GameLog): LogEntry[] | undefined {
	const [ours, rooms] = [mine, theirs].map(({ entries, cursor }) => entries.slice(0, cursor));
	return rooms.every((entry, i) => same(entry, ours[i])) ? ours.slice(rooms.length) : undefined;
}

export class SharedLink {
	/** What this Storyteller did as another changed the same thing, to decide one by one. */
	clashes = $state.raw<readonly Clash[]>([]);
	#open: OpenGame | undefined;
	#board: Grimoire | undefined;
	#game: SharedGame | undefined;
	/** The game the room has them run. */
	#gameId: GameId | undefined;
	/** The changes sent on this line, each with the one it came after. */
	// eslint-disable-next-line svelte/prefer-svelte-reactivity -- never shown
	#sent = new Set<string>();
	readonly #parts = deskParts();
	#desk = this.#newDesk();
	#stopBoard: (() => void) | undefined;
	#arrived: ((gameId: GameId | undefined) => void) | undefined;
	/** It came before anybody waited for it. */
	#here: { gameId: GameId | undefined } | undefined;
	readonly #host: RoomHost;

	constructor(host: RoomHost) {
		this.#host = host;
	}

	/** The open game. */
	get game(): OpenGame | undefined {
		return this.#open;
	}

	attach(open: OpenGame): void {
		if (this.#open === open) return;
		this.#open?.share(undefined);
		this.#closeBoard();
		this.#open = open;
		// The room speaks first, after a line opens and as another joins: it asks for this game.
		const { together, ready } = this.#host.storytellers;
		if (!together || !ready) return;
		if (open.viewOnly) return;
		if (open.game.gameId !== this.#gameId) this.#share(open);
		else if (this.#game) this.#play(open, this.#game);
		else this.#host.send({ type: 'want-shared-game' });
	}

	showBoard(board: Grimoire): void {
		if (this.#board === board) return;
		this.#closeBoard();
		this.#board = board;
		const { gameId } = board.game;
		this.#stopBoard = $effect.root(() => {
			for (const [name, part] of Object.entries(this.#parts))
				$effect(() => {
					const value = part.read(board, this.#host);
					// How it ended is told even once the game is nobody's to change.
					if (!this.#host.storytellers.ready || !this.#host.storytellers.together) return;
					if (this.#gameId !== gameId && name !== 'ended') return;
					untrack(() => {
						this.#desk.changed(name, value);
						if (name === 'ended' && value.ended) this.#over(gameId);
					});
				});
		});
	}

	/** The game the others run, once it is on this device; undefined when there is none yet. */
	arrives(hasGame: boolean): Promise<GameId | undefined> {
		if (this.#here?.gameId || (this.#here && !hasGame)) return Promise.resolve(this.#here.gameId);
		return new Promise((done) => {
			const wait = setTimeout(() => done(undefined), ARRIVES_MS);
			this.#arrived = (gameId) => {
				if (!gameId && hasGame) return;
				clearTimeout(wait);
				this.#arrived = undefined;
				done(gameId);
			};
		});
	}

	async receive(message: SharedGameMessage): Promise<void> {
		switch (message.type) {
			case 'share-wanted': {
				this.#gameId = this.#game = undefined;
				const open = this.#open;
				if (open && !open.viewOnly && !endedGames.read()[open.game.gameId]) this.#share(open);
				this.#host.storytellers.settle();
				return this.#came(undefined);
			}
			case 'shared-game':
				return this.#whole(message);
			case 'shared-change': {
				const clashes = this.#game?.hear(message);
				if (!this.#game) return;
				if (!clashes) return void this.#host.send({ type: 'want-shared-game' });
				this.#open?.showShared();
				this.#flush();
				return this.#clashed(clashes);
			}
			case 'desk': {
				this.#heard(message.gameId, message.part, message.change, !!message.mine);
				// The only word of a game that was over already as this device connected.
				if (message.part === 'ended') this.#host.storytellers.settle();
			}
		}
	}

	/** Does what the other Storyteller's change got in the way of, or lets it go. */
	decide(mine: boolean): void {
		const [clash, ...rest] = this.clashes;
		this.clashes = rest;
		if (mine && clash) this.#redo(clash.command);
	}

	/** The others left: the game goes on here as it is. */
	alone(): void {
		this.#open?.share(undefined);
		this.#gameId = this.#game = undefined;
		this.#desk = this.#newDesk();
		this.clashes = [];
	}

	stop(): void {
		this.#open?.share(undefined);
		this.#closeBoard();
		this.#open = this.#game = this.#gameId = undefined;
	}

	#newDesk(): SharedDesk {
		return new SharedDesk((part, change) => {
			const gameId = this.#board?.game.gameId ?? this.#gameId;
			return !!gameId && this.#host.send({ type: 'desk', gameId, part, change });
		});
	}

	#closeBoard(): void {
		this.#stopBoard?.();
		this.#stopBoard = this.#board = undefined;
	}

	/** The others run this device's open game from now on. */
	#share(open: OpenGame): void {
		const { gameId } = open.game;
		const { storytellers } = this.#host;
		const log = marked(open.session.log, storytellers.me!);
		const id = crypto.randomUUID();
		this.#gameId = gameId;
		storytellers.runs(gameId);
		this.#sent.clear();
		this.#play(open, undefined, { log, last: id });
		// In setup there is no board yet: one reads what it would open with.
		const board = this.#board ?? new Grimoire(open);
		const desk: Desk = {};
		for (const [name, part] of Object.entries(this.#parts))
			desk[name] = untrack(() => part.read(board, this.#host));
		this.#host.send({ type: 'share-game', id, gameId, version: SAVED_GAME_VERSION, log, desk });
	}

	/** Runs the open game through the shared one: the one there is, or a new one from `start`. */
	#play(open: OpenGame, game: SharedGame): void;
	#play(open: OpenGame, game: undefined, start: { log: GameLog; last: string }): void;
	#play(
		open: OpenGame,
		game: SharedGame | undefined,
		start?: { log: GameLog; last: string }
	): void {
		open.share((ctx) => {
			const by = { id: this.#host.storytellers.me!, name: playerName.current.trim() };
			const shared = game?.movedTo(ctx) ?? new SharedGame(start!.log, start!.last, ctx, by);
			this.#game = shared;
			return {
				get session() {
					return shared.session;
				},
				run: (command: Command) => {
					const result = shared.run(command);
					this.#flush();
					return result;
				},
				goTo: (cursor: number) => {
					shared.goTo(cursor);
					this.#flush();
				}
			};
		});
	}

	#flush(): void {
		for (const change of this.#game?.toSend ?? []) {
			const key = `${change.id} ${change.after}`;
			if (this.#sent.has(key)) continue;
			if (!this.#host.send({ type: 'shared-change', ...change })) return;
			this.#sent.add(key);
		}
	}

	/** The room's whole game: joined, back after being away, or another game altogether. */
	async #whole({ gameId, version, log, desk, last, recent }: Shared): Promise<void> {
		const open = this.#open;
		if (version !== SAVED_GAME_VERSION) {
			// Another build's game can't be read here: nothing is changed until this one is as new.
			open?.setViewOnly(true);
			lookForNewerBuild();
			return toast(t('co-storytellers.update'));
		}
		const known = this.#gameId === gameId;
		this.#gameId = gameId;
		this.#host.storytellers.runs(gameId);
		this.#sent.clear();
		if (!known) this.#desk = this.#newDesk();
		if (open?.game.gameId !== gameId) {
			this.#game = undefined;
			await this.#keep(gameId, log, desk);
			// A page that loads again can open it meanwhile, and others can have changed it since.
			if (this.#open?.game.gameId === gameId)
				return void this.#host.send({ type: 'want-shared-game' });
			this.#host.storytellers.settle();
			this.#came(gameId);
			return this.#goTo(gameId);
		}
		if (this.#game) {
			const clashes = this.#game.catchUp(log, { last, recent });
			open.showShared();
			this.#clashed(clashes);
		} else {
			const extra = onTop(open.session.log, log);
			this.#play(open, undefined, { log, last });
			if (extra) this.#game!.remember(extra);
			else if (!onTop(log, open.session.log)) toast(t('co-storytellers.tookTheirs'));
			open.showShared();
		}
		for (const [part, value] of Object.entries(desk)) this.#catchUp(gameId, part, value);
		this.#flush();
		this.#host.storytellers.settle();
		this.#came(gameId);
	}

	/** Keeps the others' game on this device, for its screens to open. */
	async #keep(gameId: GameId, log: GameLog, desk: Desk): Promise<void> {
		await gameStore().save(toSavedGame(openSession(log), Date.now()));
		for (const [part, value] of Object.entries(desk)) this.#catchUp(gameId, part, value);
		// A slow game has a room of its own, which this one is from now on.
		if (desk.settings?.slow && hostRoom.slowGame === undefined) hostRoom.giveTo(gameId);
	}

	/** Another Storyteller opened this game: this device's screens go there too. */
	#goTo(gameId: GameId): void {
		const here = this.#open;
		if (!here) return;
		this.#closeBoard();
		this.#open = undefined;
		this.#host.clearGame();
		if (!page.url.pathname.startsWith('/game/')) return;
		leaveWithoutAsking(() => void goto(resolve('/game/[gameId]', { gameId })));
	}

	#came(gameId: GameId | undefined): void {
		this.#here = { gameId };
		this.#arrived?.(gameId);
	}

	/** This device's `part` of the game now, where its board is open. */
	#mine(gameId: GameId, part: string): { board?: Grimoire; value: DeskValue } {
		const board = this.#board?.game.gameId === gameId ? this.#board : undefined;
		const value = board
			? untrack(() => this.#parts[part].read(board, this.#host))
			: this.#desk.known(part);
		return { board, value };
	}

	#catchUp(gameId: GameId, part: string, theirs: unknown): void {
		if (!(part in this.#parts)) return;
		const { board, value } = this.#mine(gameId, part);
		const next = this.#desk.catchUp(part, theirs, value);
		if (next) this.#parts[part].keep(gameId, next, board, this.#host);
	}

	#heard(gameId: GameId, part: string, change: unknown, mine: boolean): void {
		if (!(part in this.#parts)) return;
		const { board, value } = this.#mine(gameId, part);
		const next = this.#desk.hear(part, change, mine, value);
		if (!next) return;
		this.#parts[part].keep(gameId, next, board, this.#host);
		if (part === 'ended' && next.ended) this.#over(gameId);
	}

	/** The game is over, so it is nobody's to change until somebody reopens it. */
	#over(gameId: GameId): void {
		if (this.#gameId !== gameId) return;
		this.#open?.share(undefined);
		this.#gameId = this.#game = undefined;
		this.#host.storytellers.runs(undefined);
		this.clashes = [];
	}

	/** Asks about what both changed, and says what can't be done any more. */
	#clashed(clashes: readonly Clash[]): void {
		if (clashes.some(({ first }) => !first)) toast(t('co-storytellers.cantAnyMore'));
		const both = clashes.filter(({ first }) => first);
		if (both.length) this.clashes = [...this.clashes, ...both];
	}

	#redo(command: Command): void {
		const result = this.#open?.run(command);
		if (result && !result.ok) toast(t('co-storytellers.cantAnyMore'));
	}
}
