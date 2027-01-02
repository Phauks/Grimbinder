/**
 * Seating (Trevor, 2026-10-31: arrange seats, open and lock seating, and count off "are all
 * very similar toolings", so one tool). Its tools are always in the pane's Seats, where a seat
 * is dragged on the board beside it with no mode (Trevor, 2026-12-23: "we can always show the
 * functionality under seating"). The mode, with a Done, is for what needs the board to itself:
 * moving seats on a phone, with the tools in the top bar (BoardToolbar); arranging the room map;
 * and Seating opened from Character selection or the bag draw, which lets the
 * room's phones move their seats ("switch starts on", Trevor, 2026-11-01) and whose Done goes
 * back there.
 * Letting phones move and Count off work before anyone has joined: they open the room first (Trevor,
 * 2026-11-02: "Even if no one is in the room yet").
 */
import { goto } from '$app/navigation';
import { resolve } from '$app/paths';
import type { GameId } from '#lib/core/model/index.ts';
import type { ClientMessage } from '#lib/core/sync/room.ts';
import { finishCountOff } from '#lib/features/room/count-off.ts';
import { roomHost } from '#lib/features/room/host.svelte.ts';
import { playersDialog } from '#lib/features/room/players-dialog.svelte.ts';
import { sidePane } from '#lib/features/room/side-pane.svelte.ts';
import type { Grimoire } from '#lib/features/grimoire/grimoire.svelte.ts';
import type { SeatArranging } from '#lib/features/board/seat-arranging.svelte.ts';

/** The setup screen Seating was opened from, which its Done goes back to. */
export type SeatingFrom = 'setup' | 'draw';

/** A game whose board should open in Seating, and the setup screen it was opened from. */
let requested = $state<{ gameId: GameId; from: SeatingFrom }>();
let backTo: { gameId: GameId; from: SeatingFrom } | undefined;
/** What the mode arranges, whose tools the pane's Seats holds beside the board. */
let tools = $state<'seats' | 'map'>('seats');
/** The room map's tools in a sheet over the board, from the mode's top bar. */
export const roomMapSheet = $state({ open: false });
/** The mode let the phones move their seats itself, so its Done locks seating again. */
let opened = false;

/** Opens the board of `gameId` in Seating; Done comes back to the screen `from`. */
export async function seatingFromSetup(gameId: GameId, from: SeatingFrom): Promise<void> {
	requested = { gameId, from };
	await goto(resolve('/game/[gameId]', { gameId }));
}

/** Whether `url` is the board that `gameId`'s Seating is about to open on (not leaving setup). */
export function openingSeating(gameId: GameId, url: URL): boolean {
	return requested?.gameId === gameId && url.pathname === resolve('/game/[gameId]', { gameId });
}

/** Whether the board of `gameId` was asked to open in Seating, which this answers once. */
export function seatingRequested(gameId: GameId): boolean {
	if (requested?.gameId !== gameId) return false;
	backTo = requested;
	requested = undefined;
	return true;
}

/** Sends `message` to the room, opening one first when this device has none. */
function sendInRoom(message: ClientMessage): void {
	const host = roomHost();
	if (host.send(message)) return;
	host.prepare();
	const stop = $effect.root(() => {
		$effect(() => {
			if (host.status !== 'open') return;
			host.send(message);
			queueMicrotask(stop);
		});
	});
}

/** Turns on letting phones move their seats, or off. */
export function letPhonesMove(open: boolean): void {
	sendInRoom({ type: 'seating', open });
}

/** Count off: starts one if none is running, and opens its sheet. */
export function countOff(): void {
	if (!roomHost().countOff) sendInRoom({ type: 'count-off' });
	playersDialog.countOff = true;
}

/**
 * Whether the mode's controls are in the pane, beside the board, rather than in the top bar
 * (Trevor, 2026-11-19: "lets just move those into the right side near the other controls").
 * A phone, or a pane turned to another view, keeps them in the bar.
 */
export function seatingInPane(): boolean {
	return !!sidePane.beside && !sidePane.shut && sidePane.view === 'seats';
}

/** Whether the pane's Seats is open beside the board, so its seats drag with no hold first. */
export function seatsBeside(seatArr: SeatArranging): boolean {
	return seatingInPane() && !mapInPane(seatArr);
}

/** Whether the room map is being arranged with its tools in the pane's Seats. */
export function mapInPane(seatArr: SeatArranging): boolean {
	return seatArr.arranging && tools === 'map' && seatingInPane();
}

/** Enters the mode, for the seats or the room map, with its tools in the pane's Seats beside the board. */
export function enterSeating(seatArr: SeatArranging, what: 'seats' | 'map' = 'seats'): void {
	tools = what;
	seatArr.start(what === 'seats');
	if (sidePane.beside && !sidePane.shut) sidePane.turnTo('seats');
	// A phone came for the map: its tools are open over the board already.
	else roomMapSheet.open = what === 'map';
}

/** The mode, opened from a setup screen: with a room open, phones may move their seats too. */
export function enterFromSetup(seatArr: SeatArranging): void {
	enterSeating(seatArr);
	if (!roomHost().code || roomHost().seatingOpen) return;
	opened = true;
	letPhonesMove(true);
}

/** Done: puts a count off on the board, locks seating if the mode opened it, and leaves. */
export function leaveSeating(seatArr: SeatArranging, grimoire: Grimoire): void {
	const host = roomHost();
	if (host.countOff) finishCountOff(grimoire.open, (command) => grimoire.run(command));
	if (opened && host.seatingOpen) host.send({ type: 'seating', open: false });
	opened = false;
	seatArr.arranging = false;
	seatArr.room.reset();
	const back = backTo;
	backTo = undefined;
	if (back?.gameId !== grimoire.game.gameId) return;
	const { gameId } = back;
	void goto(
		back.from === 'draw'
			? resolve('/game/[gameId]/draw', { gameId })
			: resolve('/game/[gameId]/setup', { gameId })
	);
}
