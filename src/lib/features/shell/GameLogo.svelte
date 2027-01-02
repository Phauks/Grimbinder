<script lang="ts">
	import { APP_NAME, BRAND } from '#lib/core/brand.ts';
	import LogoArt from './LogoArt.svelte';

	/**
	 * The logo in a game's top bar (Trevor, 2026-12-23: "If space allows let's put midnight Saloon
	 * logo in active games"; "Top left"), on every game's screen. It only fills room the bar has
	 * left over, so it never moves or squeezes a button: whole, or its two moons, or not there.
	 * Only decoration: the menu beside it says the app's name to screen readers. Its moons can be
	 * pressed, as Home's (Trevor, 2027-01-02).
	 */
	interface Props {
		/**
		 * Its own width, beside a box that fills the rest of a wide bar (a player's status, a
		 * game's name); otherwise it is the bar's free stretch, and shows what fits in it.
		 */
		fixed?: boolean;
		/** At the far end of its stretch, for a phone's bar with the game's name first. */
		end?: boolean;
		/** It is night in the game: the moons stand full (moons/moves.ts). */
		night?: boolean;
	}

	let { fixed = false, end = false, night = false }: Props = $props();
</script>

<span class="game-logo" class:fixed class:end data-testid="game-logo" aria-hidden="true">
	{#if BRAND.logoSays === APP_NAME}
		<span class="whole" data-on-board><LogoArt {night} pressable /></span>
		<span class="moons" data-on-board><LogoArt moons {night} pressable /></span>
	{/if}
</span>

<style>
	.game-logo {
		display: flex;
		flex: 1 1 0;
		align-items: center;
		min-width: 0;
		container: game-logo / inline-size;
	}
	.end {
		justify-content: flex-end;
	}
	/* Its colour is set here, where data-on-board swaps the ink for one that reads on a picture. */
	.whole,
	.moons {
		display: none;
		color: var(--heading);
	}
	.moons {
		--logo-height: calc(1.6 * var(--u));
	}
	@container game-logo (min-width: 4rem) and (max-width: 7.99rem) {
		.moons {
			display: block;
		}
	}
	@container game-logo (min-width: 8rem) {
		.whole {
			display: block;
		}
	}
	.fixed {
		display: none;
		flex: none;
		width: max(8rem, calc(8 * var(--u)));
	}
	@container beside (min-width: 50rem) {
		.fixed {
			display: flex;
		}
	}
</style>
