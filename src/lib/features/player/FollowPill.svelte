<script lang="ts">
	import { followedName } from '#lib/features/room/followed-view.ts';
	import type { RoomPlayer } from '#lib/features/room/player.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';

	/**
	 * Whom this device follows (plan M235), and Stop: in the toolbar over their screen, or in the
	 * middle of a phone's bottom bar (`bar`), where a player's own microphone and camera are.
	 */
	let { player, bar = false }: { player: RoomPlayer; bar?: boolean } = $props();
	const name = $derived(followedName(player.view));
</script>

{#if name}
	<span class="follow" class:bar data-frame={bar ? undefined : 'words'} data-testid="follow-pill">
		<span class="who">
			<Icon name="watchers" label={t('room.follow.following')} />
			{#if !bar}<span aria-hidden="true">{t('room.follow.following')}</span>{/if}
			<PlayerBadge {name} />
		</span>
		<Button
			variant="quiet"
			disabled={player.status !== 'open'}
			onclick={() => player.send({ type: 'follow' })}>{t('room.follow.stop')}</Button
		>
	</span>
{/if}

<style>
	.follow {
		display: inline-flex;
		flex: none;
		flex-direction: row;
		align-items: center;
		gap: var(--space-2);
		margin-inline: var(--space-3);
		color: var(--heading);
		white-space: nowrap;
	}
	.who {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		min-width: 0;
	}
	/* Stop ends the plate, edge on edge. */
	.follow:not(.bar) {
		padding-inline-end: 0;
	}
	.bar {
		flex: 0 1 auto;
		justify-content: center;
		width: 100%;
		gap: var(--space-1);
		min-width: 0;
		margin-inline: 0;
	}
	/* The eye over the name, as the tabs beside it. */
	.bar .who {
		flex-direction: column;
		gap: var(--space-1);
		max-width: calc(4 * var(--u));
	}
</style>
