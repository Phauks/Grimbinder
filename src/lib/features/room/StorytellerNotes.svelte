<script lang="ts">
	import {
		noteKey,
		notesWritten,
		type Command,
		type NoteOwner,
		type NoteWritten
	} from '#lib/core/engine/index.ts';
	import { seatsInOrder } from '#lib/core/model/index.ts';
	import type { GamePhase } from '#lib/core/rules/game-phase.ts';
	import { phaseText } from '#lib/features/reference/phase-text.ts';
	import { seatName } from '#lib/features/game/seat-label.ts';
	import SeatBadge from '#lib/features/board/SeatBadge.svelte';
	import type { OpenGame } from '#lib/features/game/session.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import OwnedNotes from '#lib/ui/notes/OwnedNotes.svelte';
	import { playersDialog } from './players-dialog.svelte.ts';
	import { sidePane } from './side-pane.svelte.ts';

	/**
	 * The Storyteller's notes in one list (Trevor, 2026-11-19: "instead of sections for players,
	 * make it so you can assign a note to a player or generally to the game"), the newest first
	 * under the day or night it was written in, as History has them (Trevor, 2026-12-23, "A: By
	 * day and night"). A seat's note mark or Notes shows that player's alone, and a new note
	 * there is theirs; leaving Notes shows them all again.
	 */
	interface Props {
		game: OpenGame;
		/** How a note is saved: the board's, with its toasts, or the game's own. */
		run?: (command: Command) => boolean;
		/** The stage of the game something was done in, as History has it. */
		stageOf: (when: Pick<NoteWritten, 'at' | 'days'>) => GamePhase;
	}

	let { game, run = (command) => game.run(command).ok, stageOf }: Props = $props();

	const viewOnly = $derived(game.viewOnly);
	const seats = $derived(seatsInOrder(game.game));
	const written = $derived(notesWritten(game.session.log));
	const notes = $derived.by(() => {
		const all = [
			...(game.game.notes ?? []).map((n) => ({ ...n, owner: 'game' as NoteOwner })),
			...seats.flatMap((s) => (s.notes ?? []).map((n) => ({ ...n, owner: s.seatId as NoteOwner })))
		];
		return all
			.map((note) => ({ note, when: written.get(noteKey(note.owner, note.noteId)) }))
			.sort((a, b) => (a.when?.order ?? 0) - (b.when?.order ?? 0))
			.map(({ note, when }) => ({ ...note, ...(when ? { under: phaseText(stageOf(when)) } : {}) }));
	});

	const owners = $derived([
		{ value: 'game' as NoteOwner, label: t('room.notes.game') },
		...seats.map((seat) => ({
			value: seat.seatId as NoteOwner,
			label: seatName(game.game, seat.seatId)
		}))
	]);

	let chosen = $state<NoteOwner[]>([]);
	// Beside the board Notes stays mounted under the other views, so it is told when it is left.
	$effect(() => {
		if (sidePane.view !== 'notes') chosen = [];
	});
	let box = $state<HTMLElement>();
	$effect(() => {
		const seatId = playersDialog.seat;
		if (seatId === undefined) return;
		playersDialog.seat = undefined;
		chosen = [seatId];
		// Two frames on, once Notes is laid out.
		requestAnimationFrame(() =>
			requestAnimationFrame(() => box?.scrollIntoView({ block: 'start' }))
		);
	});

	function change(command: Command) {
		if (!viewOnly) run(command);
	}
</script>

<div class="storyteller-notes" data-testid="storyteller-notes" bind:this={box}>
	<OwnedNotes
		{notes}
		{owners}
		bind:chosen
		readonly={viewOnly}
		hideable={false}
		underNow={() => phaseText(stageOf({ at: Date.now(), days: game.game.pastDays.length }))}
		onSave={(owner, note) =>
			change(
				owner === 'game'
					? { type: 'SetGameNote', ...note }
					: { type: 'SetSeatNote', seatId: owner, ...note }
			)}
		onDelete={(owner, noteId) =>
			change(
				owner === 'game'
					? { type: 'DeleteGameNote', noteId }
					: { type: 'DeleteSeatNote', seatId: owner, noteId }
			)}
		onMove={(from, noteId, to) => change({ type: 'MoveNote', noteId, from, to })}
	>
		{#snippet whose(seatId)}<SeatBadge
				game={game.game}
				characters={game.characters}
				{seatId}
				interactive={false}
			/>{/snippet}
	</OwnedNotes>
</div>
