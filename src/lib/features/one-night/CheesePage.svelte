<script lang="ts">
	import { page } from '$app/state';
	import { nightRules } from '#lib/core/one-night/rules.ts';
	import { normaliseRoomCode } from '#lib/core/sync/room-code.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import PlayersSection from '#lib/features/word-games/PlayersSection.svelte';
	import { cheeseThief } from './cheese-game.svelte.ts';
	import CheesePlay from './CheesePlay.svelte';
	import CheeseRoom from './CheeseRoom.svelte';
	import CheeseSetup from './CheeseSetup.svelte';
	import { playedOn } from './played-on.svelte.ts';

	/**
	 * Cheese Thief's own screen: played the way its setup last chose (one phone passed round, or
	 * each player's own device in a room), or, opened from Join game with a room's code in the
	 * URL hash, as a player in that room.
	 */
	const rules = nightRules('cheese-thief');
	const fromLink = $derived(normaliseRoomCode(page.url.hash.slice(1)) ?? undefined);
	const on = $derived(fromLink ? 'devices' : playedOn.get('cheese-thief'));
	let names = $state<string[]>([...cheeseThief.lastSetup().players]);
</script>

{#if on === 'devices'}
	<CheeseRoom {rules} joined={fromLink} />
{:else if cheeseThief.game}
	<CheesePlay game={cheeseThief.game} />
{:else}
	<Page title={rules.name} gameMenu>
		<CheeseSetup
			{rules}
			players={names}
			onstart={(setup) => cheeseThief.start({ ...setup, players: names })}
		>
			{#snippet seats()}<PlayersSection bind:players={names} />{/snippet}
		</CheeseSetup>
	</Page>
{/if}
