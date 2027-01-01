<script lang="ts">
	import { keptLocalSeats, localGuessKey } from './local-town.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ErrorBoundary from '#lib/features/errors/ErrorBoundary.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import ScratchPadDialog from '#lib/ui/scratch/ScratchPadDialog.svelte';
	import { ScratchPads, type ScratchPadState } from '#lib/ui/scratch/scratch-store.svelte.ts';
	import { characterGuesses } from './grim-guesses.ts';
	import { gameGuesses } from './guesses.svelte.ts';
	import { NotebookState } from './notebook-store.svelte.ts';
	import FollowedNotes from './FollowedNotes.svelte';
	import NotesPanel from './NotesPanel.svelte';
	import type { PlayersPhase } from '#lib/core/rules/game-phase.ts';
	import type { PublicSeat } from '#lib/core/sync/public-projection.ts';
	import { phaseText } from '#lib/features/reference/phase-text.ts';
	import type { TitledNote } from '#lib/ui/notes/note.ts';
	import { readNoteTime, stageOf, timeNow } from './note-time.ts';
	import { gameKey, lastRoom } from '#lib/features/room/room-memory.svelte.ts';
	import { releaseRoom, useRoom } from '#lib/features/room/room-connection.ts';
	import { deleteSeatNote, saveSeatNote, seatNotes } from './seat-notes.svelte.ts';

	/**
	 * The Notes tab of the players' script: notes and scratch pads, one notebook per script, kept
	 * on this device only. /play shows it, and so does the Script the Storyteller opens from the
	 * board (Trevor, 2026-10-23: "feature parity"); there the notes are the Storyteller's own.
	 */
	interface Props {
		/** The script's notebook key (`scriptKey`, or `saved:<id>` for a saved script). */
		notesKey: string | undefined;
		/**
		 * The town as the table knows it, given by the Storyteller's board, with the key its
		 * Grim tab keeps notes under; a phone reads its room instead (as PlayerGrim does).
		 */
		town?: { seats: readonly PublicSeat[]; guessKey: string; now?: PlayersPhase };
	}

	let { notesKey, town }: Props = $props();

	/** Whose the player's own notes are among those on players: the game's. */
	const OWN = 'game';

	// The player's notes on each seat, written from the Grim tab or here (Trevor, 2026-10-24).
	// svelte-ignore state_referenced_locally
	const room = town ? town.guessKey : lastRoom();
	// svelte-ignore state_referenced_locally
	const player = !town && room ? useRoom(room) : undefined;
	$effect(() => () => {
		if (player) releaseRoom(player);
	});
	/** No room and no Storyteller: the player's own town (plan M55), as the Grim tab draws it. */
	const local = $derived(!town && !room && notesKey ? notesKey : undefined);
	const seats = $derived(
		town?.seats ?? player?.view?.public?.seats ?? (local ? keptLocalSeats(local) : [])
	);
	/** Where this game's seat notes and guesses are kept: per game (`gameKey`), as the Grim tab. */
	const kept = $derived(
		town ? town.guessKey : room ? gameKey(room) : local ? localGuessKey(local) : undefined
	);
	// Set in an effect, not a derived, so the deriveds below follow what they read.
	let book = $state<ReturnType<typeof seatNotes>>();
	let guessBook = $state<ReturnType<typeof gameGuesses>>();
	$effect.pre(() => {
		book = kept ? seatNotes(kept) : undefined;
		guessBook = kept ? gameGuesses(kept) : undefined;
	});
	const notesOnSeats = $derived(book?.notes ?? {});
	const guesses = $derived(guessBook?.guesses ?? {});
	const nameOf = (seat: PublicSeat) =>
		seat.playerName ?? t('common.seat', { number: seat.seatNumber });
	let notebook = $state<NotebookState>();
	/** Where the game is up to, which a new note is kept with; nothing outside a room's game. */
	const now = $derived(town ? town.now : player?.view?.public?.now);
	const headingNow = () => {
		const stage = stageOf(now);
		return stage && phaseText(stage);
	};
	/** The player's own notes and those on each seat together, oldest first. */
	const notes = $derived(
		[
			...(notebook?.book.notes ?? []).map((n) => ({ ...n, owner: OWN })),
			...seats.flatMap((s) =>
				(notesOnSeats[s.seatId] ?? []).map((n) => ({ ...n, owner: s.seatId }))
			)
		]
			.sort((a, b) => (a.at ?? 0) - (b.at ?? 0))
			.map((n) => ({ ...n, ...(n.stage ? { under: phaseText(n.stage) } : {}) }))
	);

	$effect(() => {
		const key = notesKey;
		if (!key || notebook?.key === key) return;
		const book = new NotebookState(key);
		void book.load().then(() => {
			if (book.key === key) notebook = book;
		});
	});

	// Scratch pads per script, like the notebook's notes, in their own database on the device.
	let scratch = $state<ScratchPads>();
	let scratchPad = $state<ScratchPadState>();
	let scratchOpen = $state(false);
	$effect(() => {
		const key = notesKey;
		if (!key || scratch?.base === `player:${key}`) return;
		const pads = new ScratchPads(`player:${key}`);
		scratchOpen = false;
		void pads.load().then(() => {
			if (pads.base === `player:${key}`) scratch = pads;
		});
	});
	function openScratch(pad: ScratchPadState) {
		scratchPad = pad;
		scratchOpen = true;
	}

	// Saving can fail (private browsing, full storage): say so once, as a toast (no reflow).
	let warnedSave = false;
	$effect(() => {
		const scratchError = scratch?.saveError || scratch?.pads.some((pad) => pad.saveError);
		if (!(notebook?.saveError || scratchError) || warnedSave) return;
		warnedSave = true;
		toast(t('player.cannotSave'), t('player.cannotSaveDetail'));
	});

	/** A note written in its row (NoteList); a new one is kept only once it has words in it. */
	function saveNote(owner: string, note: Omit<TitledNote, 'noteId'> & { noteId?: string }) {
		if (owner !== OWN) return void (kept && saveSeatNote(kept, owner, note, now));
		if (!notebook) return;
		const { title, text, hidden } = note;
		notebook.updateNote(note.noteId || notebook.addNote(timeNow(now)), { title, text, hidden });
	}
	function removeNote(owner: string, noteId: string) {
		if (owner === OWN) notebook?.deleteNote(noteId);
		else if (kept) deleteSeatNote(kept, owner, noteId);
	}
	/**
	 * Gives a note to a player, or takes it back; it stays under the day it was written in. It
	 * goes from where it was only once it is saved where it is going, as the two are kept apart.
	 */
	async function moveNote(from: string, noteId: string, to: string) {
		const note = notes.find((n) => n.owner === from && n.noteId === noteId);
		if (!note || !notebook) return;
		const { title, text, hidden } = note;
		const time = readNoteTime(note);
		if (to === OWN) {
			notebook.updateNote(notebook.addNote(time), { title, text, hidden });
			if (!(await notebook.save())) return;
		} else if (kept) saveSeatNote(kept, to, { title, text, hidden, ...time }, now);
		removeNote(from, noteId);
	}
</script>

{#if player?.followedNotes}
	<FollowedNotes notes={player.followedNotes} {seats} />
{:else if !notebook}
	<p class="muted">{t('player.loading')}</p>
{:else}
	<NotesPanel
		{notes}
		pads={scratch?.pads}
		owners={[
			{ value: OWN, label: t('room.notes.game') },
			...(kept
				? seats.map((s) => ({
						value: s.seatId,
						label: nameOf(s),
						// The Traveller the town knows, or every character this player guesses, all
						// alike after the player's name (Trevor, 2026-10-27).
						characterIds: s.traveller ? [s.traveller] : characterGuesses(guesses, s.seatId)
					}))
				: [])
		]}
		underNow={headingNow}
		onSaveNote={saveNote}
		onDeleteNote={removeNote}
		onMoveNote={moveNote}
		onAddScratch={() => scratch && openScratch(scratch.add())}
		onOpenScratch={openScratch}
	/>
{/if}

{#if scratch && scratchPad}
	<ErrorBoundary area="play">
		<ScratchPadDialog
			bind:open={scratchOpen}
			pad={scratchPad}
			onDelete={() => scratchPad && void scratch!.remove(scratchPad)}
		/>
	</ErrorBoundary>
{/if}

<style>
	.muted {
		color: var(--on-surface-muted);
		font-size: 0.9rem;
	}
</style>
