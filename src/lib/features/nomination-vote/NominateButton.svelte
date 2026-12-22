<script lang="ts">
	import type { SeatId } from '#lib/core/model/index.ts';
	import type { RoomPlayer } from '#lib/features/room/player.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';

	/**
	 * Nominates the player whose sheet it is on, from this player's own phone (Trevor's pick,
	 * 2026-12-22: "On the player you tap"), in a game whose players nominate. It stays in place, off,
	 * while this player may not nominate them: at night, during a vote, or once either has had
	 * today's nomination.
	 */
	interface Props {
		player: RoomPlayer | undefined;
		seatId: SeatId | undefined;
		/** The nomination was sent; its vote opens on the board. */
		onNominated: () => void;
	}

	let { player, seatId, onNominated }: Props = $props();

	const offered = $derived(player?.view?.nominate);
	const nominee = $derived(offered?.find((id) => id === seatId));
</script>

{#if player && offered}<div class="nominate">
		<Button
			variant="accent"
			icon="nominator"
			disabled={!nominee || player.status !== 'open'}
			data-testid="nominate"
			onclick={() => nominee && player.nominate(nominee) && onNominated()}
			>{t('nomination-vote.nominate')}</Button
		>
	</div>{/if}

<style>
	.nominate {
		display: grid;
		inline-size: 100%;
		padding-block-end: var(--space-1);
	}
</style>
