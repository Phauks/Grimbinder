<script lang="ts">
	import { untrack } from 'svelte';
	import { page } from '$app/state';
	import { normaliseRoomCode } from '#lib/core/sync/room-code.ts';
	import { nightGame } from '#lib/features/modes/table-games.ts';
	import PlayersSection from '#lib/features/word-games/PlayersSection.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import CheesePlay from './CheesePlay.svelte';
	import { cardNight, diceNight } from './night-games.svelte.ts';
	import NightRoom from './NightRoom.svelte';
	import NightSetup from './NightSetup.svelte';
	import OneNightPlay from './OneNightPlay.svelte';
	import { playedOn } from './played-on.svelte.ts';

	/**
	 * A one night game's own screen: played the way its setup last chose (one phone passed round,
	 * or each player's own device in a room), or, opened from Join game with a room's code in the
	 * URL hash, as a player in that room. A game in play keeps the file it started with, so it
	 * carries on once its file is gone from the Library.
	 */
	interface Props {
		game: string;
	}

	let { game }: Props = $props();
	const rules = $derived(nightGame(game));
	const fromLink = $derived(normaliseRoomCode(page.url.hash.slice(1)) ?? undefined);
	const on = $derived(fromLink ? 'devices' : playedOn.get(game));
	/**
	 * This game's stores, whichever kind of night it has; a page is for one game. They are made
	 * here, not in a `$derived`, which doesn't follow state made inside it.
	 */
	const stores = untrack(() => ({ cards: cardNight(game), dice: diceNight(game) }));
	const cards = $derived(stores.cards.game);
	const dice = $derived(stores.dice.game);

	let names = $state<string[]>([...stores.cards.lastSetup().players]);
</script>

{#if on === 'devices'}
	<NightRoom {game} joined={fromLink} />
{:else if cards}
	<OneNightPlay game={cards} />
{:else if dice}
	<CheesePlay game={dice} />
{:else if rules}
	<Page title={rules.name} gameMenu>
		<NightSetup {rules} players={names}>
			{#snippet seats()}<PlayersSection bind:players={names} />{/snippet}
		</NightSetup>
	</Page>
{:else}
	<Page title={t('modes.game.oneNightGames')} gameMenu>
		<p class="line" data-testid="night-missing">{t('elections.missing')}</p>
	</Page>
{/if}

<style>
	.line {
		margin: 0;
		color: var(--on-surface-muted);
	}
</style>
