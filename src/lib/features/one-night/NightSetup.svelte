<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { CardTableSetup } from '#lib/core/one-night/cards-party.ts';
	import type { DiceTableSetup } from '#lib/core/one-night/dice-party.ts';
	import type { NightRules } from '#lib/core/one-night/rules.ts';
	import CheeseSetup from './CheeseSetup.svelte';
	import { cardNight, diceNight } from './night-games.svelte.ts';
	import OneNightSetup from './OneNightSetup.svelte';

	/**
	 * A one night game's first screen, for cards or dice as its file says. It deals to `players`
	 * on this phone, or, with `deal`, hands the setup to the room, which deals to whoever joined.
	 */
	interface Props {
		rules: NightRules;
		players: readonly string[];
		seats?: Snippet;
		problem?: string;
		deal?: (setup: CardTableSetup | DiceTableSetup) => void;
	}

	let { rules, players, seats, problem, deal }: Props = $props();
</script>

{#if rules.night.cards}
	{@const store = cardNight(rules.id)}
	<OneNightSetup
		{rules}
		{players}
		{seats}
		{problem}
		last={store.lastSetup()}
		onstart={(setup) => {
			if (!deal) return store.start({ ...setup, players: [...players] });
			store.remember(setup);
			deal(setup);
		}}
	/>
{:else}
	{@const store = diceNight(rules.id)}
	<CheeseSetup
		{rules}
		{players}
		{seats}
		{problem}
		last={store.lastSetup()}
		onstart={(setup) => {
			if (!deal) return store.start({ ...setup, players: [...players] });
			store.remember(setup);
			deal(setup);
		}}
	/>
{/if}
