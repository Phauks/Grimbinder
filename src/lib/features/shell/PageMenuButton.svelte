<script lang="ts">
	import { resolve } from '$app/paths';
	import AppName from './AppName.svelte';
	import { navDrawer } from './nav-drawer.svelte.ts';
	import NavMenuButton from './NavMenuButton.svelte';

	interface Props {
		/** Whether it shows: by default while no sidebar shows; Page also on a game's screen. */
		show?: boolean;
		/** The page's own heading is the logo already (Home), so it isn't there twice. */
		noLogo?: boolean;
	}

	let { show, noLogo = false }: Props = $props();
	const shown = $derived(show ?? navDrawer.pageButton);
</script>

<!-- The hamburger of a page with no sidebar showing, in its one spot on every screen: as far in
     from the top left as the sidebar's, the drawer's and a game toolbar's (--menu-inset; Trevor,
     2026-10-23: it sat somewhere else on each). On laptops and tablets the logo is beside it, at
     the sidebar's and a game toolbar's own spot (Trevor, 2026-12-24, picked "A: Laptops and
     tablets"); a phone's titles keep that room. Page reserves room for both before the title. -->
{#if shown}
	<div class="menu-spot">
		<NavMenuButton />
		{#if !noLogo}
			<!-- The way Home on the app's pages, as in the sidebar; only decoration on a game's screens. -->
			{#if navDrawer.sidebarMounted}<a
					class="logo"
					href={resolve('/')}
					data-page-logo
					data-testid="page-logo"><AppName /></a
				>{:else}<span class="logo" aria-hidden="true" data-page-logo data-testid="page-logo"
					><AppName /></span
				>{/if}
		{/if}
	</div>
{/if}

<style>
	.menu-spot {
		display: flex;
		align-items: center;
		gap: var(--menu-gap);
		position: absolute;
		/* Over the bar it stands on. */
		z-index: var(--z-above);
		top: calc(var(--app-top) + var(--menu-inset));
		left: calc(env(safe-area-inset-left) + var(--menu-inset));
	}
	.logo {
		display: none;
		text-decoration: none;
	}
	/* Page's own width for it: its .menu-room. */
	@media (min-width: 40.01rem) {
		.logo {
			display: flex;
			align-items: center;
		}
	}
</style>
