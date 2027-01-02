/**
 * A followed player's notes and guesses go to whoever follows them, while the player lets them
 * (core/sync/room-follow.ts): this game's alone, and never a note the player hid. Sent again at
 * every change, so one they hide or delete is gone from the followers' devices too.
 */
import { readFollowedNotes, type FollowedNote } from '#lib/core/sync/follow-notes.ts';
import type { SeatId } from '#lib/core/model/index.ts';
import { reportError } from '#lib/features/errors/report.svelte.ts';
import { followersIn } from '#lib/features/room/followed-view.ts';
import type { RoomPlayer } from '#lib/features/room/player.svelte.ts';
import {
	gameKey,
	gameNotesKey,
	notesOf,
	roomTable
} from '#lib/features/room/room-memory.svelte.ts';
import { gameGuesses } from './guesses.svelte.ts';
import { notebooks } from './notebook-store.svelte.ts';
import type { PlayerNote } from './notebook.ts';
import { seatNotes } from './seat-notes.svelte.ts';

const passed = (owner: string, notes: readonly PlayerNote[], seatId?: string): FollowedNote[] =>
	notes
		.filter((note) => !note.hidden)
		.map(({ noteId, title, text, at, stage }) => ({
			id: `${owner}:${noteId}`,
			title,
			text,
			...(seatId && { seatId: seatId as SeatId }),
			...(at !== undefined && { at }),
			...(stage && { stage })
		}));

/** Call from a component's setup, with the room this device plays in. */
export function passNotes(held: { readonly player: RoomPlayer | undefined }): void {
	/** Changes to the notebook, which is kept in a database. */
	let written = $state(0);
	/** A device with nothing to say leaves it to the player's other one. */
	let said = false;
	$effect(() => notebooks.onStored(() => written++));

	const to = $derived.by(() => {
		const { view, status } = held.player ?? {};
		const gets = view?.followers && view.followerShares?.includes('notes');
		if (!gets || status !== 'open' || notesOf(view) !== roomTable.gameId) return undefined;
		const followers = followersIn(view.follows, view.me.seatId).map((f) => f.follower);
		return followers.length ? followers.join() : undefined;
	});

	$effect(() => {
		const { player } = held;
		if (!player || !to) return;
		void [written, player.notesWanted];
		const room = gameKey(player.code);
		const { guesses } = gameGuesses(room);
		const { notes: onSeats } = seatNotes(room);
		const seats = Object.entries($state.snapshot(onSeats)).flatMap(([seatId, notes]) =>
			passed(seatId, notes, seatId)
		);
		let over = false;
		notebooks
			.of(gameNotesKey(player.code))
			.then((book) => {
				if (over) return;
				const own = passed('game', book?.notes ?? []);
				const notes = [...own, ...seats].sort((a, b) => (a.at ?? 0) - (b.at ?? 0));
				if (!said && !notes.length && !Object.keys(guesses).length) return;
				said = true;
				player.send({ type: 'follow-notes', notes: readFollowedNotes({ notes, guesses }) });
			})
			.catch((error: unknown) => reportError(error, { area: 'play', notify: false }));
		return () => (over = true);
	});
}
