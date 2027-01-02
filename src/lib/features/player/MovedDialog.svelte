<script lang="ts">
	import type { PlayerName } from '#lib/core/data/index.ts';
	import PlayerDisc from '#lib/features/room/PlayerDisc.svelte';
	import type { RoomPlayer } from '#lib/features/room/player.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';

	/** Tells a player that they go on in another town, and who is there (plan M246). */
	interface Props {
		open: boolean;
		player: RoomPlayer;
	}
	let { open = $bindable(), player }: Props = $props();

	const view = $derived(player.view);
	const table = $derived(view?.public);
	const storyteller = $derived(
		(table?.storytellerName?.trim() || t('day.storyteller')) as PlayerName
	);
	const names = $derived(
		(table?.seats ?? []).map(
			(seat) => seat.playerName ?? t('common.seat', { number: seat.seatNumber })
		)
	);
</script>

<Dialog bind:open title={t('modes.towns.youreIn', { number: (view?.place?.town ?? 0) + 1 })}>
	<div class="body" data-testid="moved-town">
		<p>{t('modes.towns.keepCharacter')}</p>
		<h3>{t('day.storyteller')}</h3>
		<div class="row">
			<PlayerDisc name={storyteller} avatar={table?.storyteller?.avatar} />
			<PlayerBadge name={storyteller} />
		</div>
		<h3>{t('room.players.title')}</h3>
		<div class="row">
			{#each names as name, i (i)}<PlayerBadge {name} />{/each}
		</div>
	</div>
	{#snippet actions()}
		<Button variant="solid" onclick={() => (open = false)}>{t('voice.record.done')}</Button>
	{/snippet}
</Dialog>

<style>
	.body {
		display: grid;
		gap: var(--space-2);
	}
	p,
	h3 {
		margin: 0;
	}
	h3 {
		font-size: 1rem;
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
	}
</style>
