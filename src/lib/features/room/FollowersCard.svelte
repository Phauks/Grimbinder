<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import NoticeCard from '#lib/ui/layout/NoticeCard.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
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
	let choosing = $state(false);

	const gameId = $derived(player.view?.gameId);
	const shown = $derived(
		player.view?.followers === false && player.status === 'open' && asked !== gameId
	);
	/** They chose otherwise than it starts as: messages alone. */
	const chosen = $derived((player.view?.followerShares ?? ['messages']).join() !== 'messages');
	function done(): void {
		asked = gameId;
		writeStored(KEY, gameId);
	}
</script>

{#if shown}
	<NoticeCard title={t('room.follow.ask')} testid="followers-card" onClose={done}>
		<p>{chosen ? t('room.follow.askChosen') : t('room.follow.askText')}</p>
		{#snippet actions()}
			<Button onclick={() => (choosing = true)}>{t('room.follow.choose')}</Button>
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
<LazyDialog load={() => import('./FollowerChoices.svelte')} bind:open={choosing} {player} />
