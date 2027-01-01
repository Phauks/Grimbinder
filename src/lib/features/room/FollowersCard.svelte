<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import NoticeCard from '#lib/ui/layout/NoticeCard.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { readStored, writeStored } from '#lib/ui/stored.ts';
	import type { RoomPlayer } from './player.svelte.ts';

	/**
	 * Asks a player, once a game, whether spectators may follow them (plan M235), as the
	 * Storyteller allows it. Closed, it is a no; their own seat's sheet has the switch.
	 */
	let { player }: { player: RoomPlayer } = $props();

	/** The game this device closed or answered it in, so a reload doesn't ask again. */
	const KEY = 'grim-games:followers-asked';
	let asked = $state(readStored<string>(KEY));

	const gameId = $derived(player.view?.gameId);
	const shown = $derived(
		player.view?.followers === false && player.status === 'open' && asked !== gameId
	);
	function done(): void {
		asked = gameId;
		writeStored(KEY, gameId);
	}
</script>

{#if shown}
	<NoticeCard title={t('room.follow.ask')} testid="followers-card" onClose={done}>
		<p>{t('room.follow.askText')}</p>
		{#snippet actions()}
			<Button
				variant="accent"
				icon="watchers"
				onclick={() => {
					if (player.send({ type: 'followers', on: true })) done();
				}}>{t('room.follow.yes')}</Button
			>
		{/snippet}
	</NoticeCard>
{/if}
