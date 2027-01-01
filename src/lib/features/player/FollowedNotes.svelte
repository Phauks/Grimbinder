<script lang="ts">
	import type { FollowedNotes } from '#lib/core/sync/follow-notes.ts';
	import type { PublicSeat } from '#lib/core/sync/public-projection.ts';
	import { phaseText } from '#lib/features/reference/phase-text.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import OwnedNotes from '#lib/ui/notes/OwnedNotes.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import { stageOf } from './note-time.ts';

	/** The Notes tab of someone following a player: that player's own notes, to read only. */
	let { notes, seats }: { notes: FollowedNotes; seats: readonly PublicSeat[] } = $props();

	const OWN = 'game';
	const nameOf = (seat: PublicSeat) =>
		seat.playerName ?? t('common.seat', { number: seat.seatNumber });
	const shown = $derived(
		notes.notes.map(({ id, title, text, seatId, stage }) => {
			const phase = stageOf(stage);
			const owner = seats.some((s) => s.seatId === seatId) ? seatId! : OWN;
			const under = phase && phaseText(phase);
			return { noteId: id, title, text, hidden: false, owner, ...(under && { under }) };
		})
	);
	const nothing = () => {};
</script>

<div class="notes" data-testid="followed-notes">
	<OwnedNotes
		notes={shown}
		owners={[
			{ value: OWN, label: t('room.notes.game') },
			...seats.map((s) => ({ value: s.seatId, label: nameOf(s) }))
		]}
		readonly
		hideable={false}
		onSave={nothing}
		onDelete={nothing}
		onMove={nothing}
	>
		{#snippet whose(seatId)}{@const seat = seats.find((s) => s.seatId === seatId)}<PlayerBadge
				name={seat ? nameOf(seat) : ''}
			/>{/snippet}
	</OwnedNotes>
</div>

<style>
	.notes {
		padding-block: var(--space-2);
	}
</style>
