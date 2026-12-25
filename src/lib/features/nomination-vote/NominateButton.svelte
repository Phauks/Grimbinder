<script lang="ts">
	import type { PublicSeat } from '#lib/core/sync/public-projection.ts';
	import type { RoomPlayer } from '#lib/features/room/player.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';

	/**
	 * Nominates the player whose sheet it is on, from this player's own phone (Trevor's pick,
	 * 2026-12-22: "On the player you tap"), in a game whose players nominate. It stays in place, off,
	 * while this player may not nominate them: at night, during a vote, before the Storyteller opens
	 * nominations, or once either has had today's nomination. It asks first (Trevor, 2026-12-24:
	 * "Add confirmation screen when requesting a nomination").
	 */
	interface Props {
		player: RoomPlayer | undefined;
		/** The player on the sheet, and their name as this player knows it. */
		seat: PublicSeat | undefined;
		nameOf: (seat: PublicSeat) => string;
		/** The nomination was sent; its vote opens on the board. */
		onNominated: () => void;
	}

	let { player, seat, nameOf, onNominated }: Props = $props();

	const offered = $derived(player?.view?.nominate);
	const nominee = $derived(offered?.find((id) => id === seat?.seatId));
	const off = $derived(!nominee || player?.status !== 'open');
	const closed = $derived(!!player?.view?.nominationsClosed);
	const once = $derived(!!player?.script && rulesetOf(player.script).nominations.perDay === 1);
	let asking = $state(false);
</script>

{#if player && offered}<div class="nominate">
		<Button
			variant="accent"
			icon="nominator"
			disabled={off}
			data-testid="nominate"
			onclick={() => (asking = true)}
			>{t(closed ? 'nomination-vote.notOpen' : 'nomination-vote.nominate')}</Button
		>
	</div>
	<ConfirmDialog
		bind:open={asking}
		title={t('nomination-vote.ask', { name: seat ? nameOf(seat) : '' })}
		description={t(once ? 'nomination-vote.askOnce' : 'nomination-vote.askEveryone')}
		disabled={off}
		onConfirm={() => nominee && player.nominate(nominee) && onNominated()}
	/>{/if}

<style>
	.nominate {
		display: grid;
		inline-size: 100%;
		padding-block-end: var(--space-1);
	}
</style>
