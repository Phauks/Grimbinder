<script lang="ts">
	import { page } from '$app/state';
	import { normaliseRoomCode } from '#lib/core/sync/room-code.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import PlayersSection from '#lib/features/word-games/PlayersSection.svelte';
	import { oneNight } from './one-night-game.svelte.ts';
	import OneNightPlay from './OneNightPlay.svelte';
	import OneNightRoom from './OneNightRoom.svelte';
	import OneNightSetup from './OneNightSetup.svelte';
	import { playedOn } from './played-on.svelte.ts';

	/**
	 * One Night's own screen: played the way its setup last chose (one phone passed round, or
	 * each player's own device in a room), or, opened from Join game with a room's code in the
	 * URL hash, as a player in that room.
	 */
	const fromLink = $derived(normaliseRoomCode(page.url.hash.slice(1)) ?? undefined);
	const on = $derived(fromLink ? 'devices' : playedOn.get('one-night'));
	let names = $state<string[]>([...oneNight.lastSetup().players]);
</script>

{#if on === 'devices'}
	<OneNightRoom joined={fromLink} />
{:else if oneNight.game}
	<OneNightPlay game={oneNight.game} />
{:else}
	<Page title={t('one-night.oneNight')} gameMenu>
		<OneNightSetup
			players={names}
			onstart={(setup) => oneNight.start({ ...setup, players: names })}
		>
			{#snippet seats()}<PlayersSection bind:players={names} />{/snippet}
		</OneNightSetup>
	</Page>
{/if}
