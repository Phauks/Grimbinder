<script lang="ts">
	import type { PublicSeat } from '#lib/core/sync/public-projection.ts';
	import {
		MAX_LOCAL_NAME_LENGTH,
		renameSeat,
		setDead,
		setVoteUsed,
		type LocalTown
	} from '#lib/core/town/local-town.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { gameRuleset } from '#lib/features/reference/game-words.svelte.ts';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { localTown, saveLocalTown } from './local-town.svelte.ts';

	/**
	 * A players-only game's seat (plan M55, Trevor 2026-11-05): what the town knows about it,
	 * marked by the player as the real Storyteller announces it, at the top of the seat's sheet.
	 */
	interface Props {
		notesKey: string;
		seat: PublicSeat;
	}

	let { notesKey, seat }: Props = $props();

	function edit(change: (town: LocalTown) => LocalTown) {
		saveLocalTown(notesKey, change(localTown(notesKey)));
	}
	/** The name as typed, spaces and all, for its field. */
	const name = $derived(localTown(notesKey).seats.find((s) => s.id === seat.seatId)?.name ?? '');
</script>

<div class="local" data-testid="local-seat">
	<TextField
		label={t('player.grim.playerName')}
		value={name}
		maxlength={MAX_LOCAL_NAME_LENGTH}
		oninput={(typed) => edit((town) => renameSeat(town, seat.seatId, typed))}
		testid="local-seat-name"
	/>
	<Toggle
		label={t('player.grim.markDead')}
		checked={seat.dead}
		onChange={(dead) => edit((town) => setDead(town, seat.seatId, dead))}
	/>
	<!-- Only the dead have a ghost vote: in place but off while alive, so nothing moves. None in
	     a game whose dead don't vote (Werewolf). -->
	{#if gameRuleset().death.vote !== 'none'}
		<Toggle
			label={t('player.grim.ghostVoteUsed')}
			checked={seat.ghostVote === 'used'}
			disabled={!seat.dead}
			onChange={(used) => edit((town) => setVoteUsed(town, seat.seatId, used))}
		/>
	{/if}
</div>

<style>
	/* One line each, over the seat's guesses. */
	.local {
		display: grid;
		gap: var(--space-2);
		padding-bottom: var(--space-2);
		border-bottom: 1px solid var(--border);
	}
</style>
