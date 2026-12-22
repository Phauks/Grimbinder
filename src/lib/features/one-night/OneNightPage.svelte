<script lang="ts">
	import { page } from '$app/state';
	import { nightRules } from '#lib/core/one-night/rules.ts';
	import { normaliseRoomCode } from '#lib/core/sync/room-code.ts';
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
	const rules = nightRules('one-night');
	const fromLink = $derived(normaliseRoomCode(page.url.hash.slice(1)) ?? undefined);
	const on = $derived(fromLink ? 'devices' : playedOn.get('one-night'));
	let names = $state<string[]>([...oneNight.lastSetup().players]);
</script>

{#if on === 'devices'}
	<OneNightRoom {rules} joined={fromLink} />
{:else if oneNight.game}
	<OneNightPlay game={oneNight.game} />
{:else}
	<Page title={rules.name} gameMenu>
		<OneNightSetup
			{rules}
			players={names}
			onstart={(setup) => oneNight.start({ ...setup, players: names })}
		>
			{#snippet seats()}<PlayersSection bind:players={names} />{/snippet}
		</OneNightSetup>
	</Page>
{/if}
