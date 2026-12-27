/**
 * Going on in our app from a browser on the same computer, or back, before or during a game
 * (core/sync/room-move.ts; Trevor, 2026-12-26). This half is always loaded, so it's small: what
 * covers the page, and what the room's sockets tell it. Each step of a move is in
 * `moving-steps.ts`, loaded when someone moves.
 */
import { parseMovedHash, type MoveOffered } from '#lib/core/sync/room-move-links.ts';
import type { MoveAbout } from '#lib/core/sync/room-move.ts';
import type { ClientMessage, ServerMessage } from '#lib/core/sync/room-protocol.ts';
import { reportError } from '#lib/features/errors/report.svelte.ts';

/** A socket of this device as someone in a room. */
export interface RoomSide {
	readonly code: string;
	readonly role: 'host' | 'player';
	send(message: ClientMessage): boolean;
}

/**
 * What covers the page: they went on in the other one (`away`), which doesn't answer (`closed`),
 * or a link asks to bring their game here (`asks`), or this one is taking their place (`taking`),
 * or the link had run out (`expired`), or there was no connection (`failed`).
 */
export type MoveStage = 'away' | 'closed' | 'asks' | 'taking' | 'expired' | 'failed';

/** The link that asks, and what the question says of it. */
export interface Asked extends MoveOffered {
	/** The room this device runs, which theirs takes the place of. */
	replaces?: string;
	/** The game, once the room has said; null when there was no answer. */
	about?: MoveAbout | null;
}

interface Move {
	stage?: MoveStage;
	/** The room to ask their place back from. */
	room?: string;
	asked?: Asked;
}

let now = $state.raw<Move>({});
/** Where a move is, for `moving-steps.ts` to change. */
export const move = {
	get now(): Move {
		return now;
	},
	set(next: Move): void {
		now = next;
	},
	/** The link this page just opened. */
	offer: undefined as { code: string; ticket: string; secret: string; until: number } | undefined,
	// Not shown anywhere, so not reactive.
	// eslint-disable-next-line svelte/prefer-svelte-reactivity
	sides: new Set<RoomSide>()
};

type Steps = typeof import('./moving-steps.ts');
/** Runs a step once its code is here; a failure is reported, and the page stays as it is. */
async function run(step: (steps: Steps) => unknown): Promise<void> {
	try {
		await step(await import('./moving-steps.ts'));
	} catch (e) {
		void reportError(e, { area: 'room' });
	}
}

export const moving = {
	get stage(): MoveStage | undefined {
		return now.stage;
	},

	/** This device is in a room as `side`, until the returned function runs. */
	joined(side: RoomSide): () => void {
		move.sides.add(side);
		return () => move.sides.delete(side);
	},

	/** `side` is connected, or again: a link opened a moment ago still works. */
	opened(side: RoomSide): void {
		const { offer } = move;
		if (offer?.code !== side.code || offer.until < Date.now()) return;
		side.send({ type: 'move-offer', ticket: offer.ticket });
	},

	/** What the room says of moving; false for its other messages. */
	hear(side: RoomSide, message: ServerMessage): boolean {
		if (message.type === 'refused' && message.reason === 'moved' && now.stage === undefined) {
			move.set({ stage: 'away' });
			void run((steps) => steps.wentAway(side.code));
			return false;
		}
		if (message.type !== 'move-asked') return false;
		void run((steps) => steps.handOver(side.code, message));
		return true;
	},

	/** Opens room `code` in the other one, which takes their place once it is there. */
	go: (code: string) => run((steps) => steps.go(code)),

	/** Opens room `code` in the other one, for someone not in it here. */
	join: (code: string) => run((steps) => steps.join(code)),

	/** The page that says they went on in the other one, by its address. */
	left(url: URL): void {
		const code = parseMovedHash(url.hash);
		if (code && now.stage === undefined) move.set({ stage: 'away', room: code });
	},

	/**
	 * The page opened with a link from the other one: asks first, and nothing on this device
	 * changes before the answer.
	 */
	take: (url: URL) => run((steps) => steps.take(url))
};
