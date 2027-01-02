/**
 * One game's log on a Storyteller's device, in step with the room's (core/sync/shared-game.ts):
 * the open game's (shared-link.svelte.ts), or another town's (game-towns/other-towns.svelte.ts).
 */
import type { Command, GameLog, LogEntry } from '#lib/core/engine/index.ts';
import {
	SharedGame,
	type Clash,
	type SharedBy,
	type SharedChange,
	type SharedGameMessage
} from '#lib/core/sync/shared-game.ts';
import type { OpenGame } from '#lib/features/game/session.svelte.ts';

type Shared = Extract<SharedGameMessage, { type: 'shared-game' }>;

const same = (a: LogEntry | undefined, b: LogEntry | undefined) =>
	JSON.stringify(a) === JSON.stringify(b);

/** What `mine` has on top of `theirs`, or undefined when they went different ways. */
function onTop(mine: GameLog, theirs: GameLog): LogEntry[] | undefined {
	const [ours, rooms] = [mine, theirs].map(({ entries, cursor }) => entries.slice(0, cursor));
	return rooms.every((entry, i) => same(entry, ours[i])) ? ours.slice(rooms.length) : undefined;
}

export class SharedPlay {
	#game: SharedGame | undefined;
	/** The changes sent on this line, each with the one it came after. */
	readonly #sent = new Set<string>();
	readonly #send: (change: { type: 'shared-change' } & SharedChange) => boolean;
	readonly #by: () => SharedBy;

	constructor(
		send: (change: { type: 'shared-change' } & SharedChange) => boolean,
		by: () => SharedBy
	) {
		this.#send = send;
		this.#by = by;
	}

	get on(): boolean {
		return !!this.#game;
	}

	/** Runs `open` through the shared game from `start`. */
	start(open: OpenGame, start: { log: GameLog; last: string }): void {
		this.#play(open, start);
	}

	/** The shared game goes on in another screen's `open`. */
	goOn(open: OpenGame): void {
		if (this.#game) this.#play(open);
	}

	stop(): void {
		this.#game = undefined;
	}

	/** The room says anew what it has: everything still on its way is sent again. */
	again(): void {
		this.#sent.clear();
	}

	#play(open: OpenGame, start?: { log: GameLog; last: string }): void {
		open.share((ctx) => {
			const shared = start
				? new SharedGame(start.log, start.last, ctx, this.#by())
				: this.#game!.movedTo(ctx);
			this.#game = shared;
			return {
				get session() {
					return shared.session;
				},
				run: (command: Command) => {
					const result = shared.run(command);
					this.flush();
					return result;
				},
				goTo: (cursor: number) => {
					shared.goTo(cursor);
					this.flush();
				}
			};
		});
	}

	/** Sends what the room hasn't taken; what can't go now waits. */
	flush(): void {
		for (const change of this.#game?.toSend ?? []) {
			const key = `${change.id} ${change.after}`;
			if (this.#sent.has(key)) continue;
			if (!this.#send({ type: 'shared-change', ...change })) return;
			this.#sent.add(key);
		}
	}

	/** A change the room took; undefined when one is missing, so the whole game is needed. */
	hear(open: OpenGame | undefined, change: SharedChange): Clash[] | undefined {
		const clashes = this.#game?.hear(change);
		if (!clashes) return undefined;
		open?.showShared();
		this.flush();
		return clashes;
	}

	/**
	 * The room's whole game, in place of `open`'s. `replaced`: this device had gone another way,
	 * which the room's doesn't have.
	 */
	catchUp(open: OpenGame, { log, last, recent }: Shared): { clashes: Clash[]; replaced: boolean } {
		let clashes: Clash[] = [];
		let replaced = false;
		if (this.#game) clashes = this.#game.catchUp(log, { last, recent });
		else {
			const extra = onTop(open.session.log, log);
			replaced = !extra && !onTop(log, open.session.log);
			this.#play(open, { log, last });
			if (extra) this.#game!.remember(extra);
		}
		open.showShared();
		return { clashes, replaced };
	}
}
