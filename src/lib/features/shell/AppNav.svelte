<script lang="ts">
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { navDrawer } from './nav-drawer.svelte.ts';
	import { onDestroy } from 'svelte';
	import { resolve } from '$app/paths';
	import AppName from './AppName.svelte';
	import NavList from './NavList.svelte';
	import NavMenuButton from './NavMenuButton.svelte';

	// Lets the hamburger act on this sidebar rather than the drawer while it is on the page.
	// Set before the page renders, so its title row knows at once whether to carry the
	// hamburger (no jump on the first frame).
	navDrawer.sidebarMounted = true;
	onDestroy(() => (navDrawer.sidebarMounted = false));
</script>

<!-- The left sidebar on wide screens. There is no app header (2026-10-22): the app's
     name and the hamburger that closes it head the sidebar, and Account and Settings end it. -->
{#if !navDrawer.hidden}
	<nav class="app-nav" aria-label={t('shell.navLabel')}>
		<div class="nav-pin">
			<div class="nav-scroll" {@attach moreGlow} data-own-scroll>
				<div class="brand-row">
					<NavMenuButton />
					<a class="brand" href={resolve('/')}><AppName /></a>
				</div>
				<NavList />
			</div>
		</div>
	</nav>
{/if}

<style>
	.app-nav {
		display: none;
	}
	@media (min-width: 64rem) {
		/* The column runs the page's whole length, so its dividing line reaches the bottom
		   wherever the page is scrolled (2026-10-16). */
		.app-nav {
			display: block;
			flex: none;
			width: calc(14 * var(--u));
			border-right: 1px solid var(--border);
		}
		/* The links stay in view while the page scrolls. */
		.nav-pin {
			position: sticky;
			top: var(--app-top);
			height: calc(100dvh - var(--app-top));
		}
		/* Ends above a bar pinned to the screen's foot (base.css), which would hide its last links. */
		:global(body:has(.pinned-bottom)) .nav-pin {
			height: calc(100dvh - var(--app-top) - var(--pinned-room) - env(safe-area-inset-bottom));
		}
		/* Inside the column that stays in view, so its glowing lines stay with it. */
		.nav-scroll {
			display: flex;
			flex-direction: column;
			gap: var(--space-2);
			height: 100%;
			overflow-y: auto;
			/* No top padding: a pinned section heading stops at the very top, so no rows show
			   in a strip above it (Trevor, 2026-11-05). The brand row holds that space instead. */
			padding: 0 var(--menu-inset) var(--space-4);
		}
		/* The app's logo beside the hamburger, where the header had them, no taller than it, so the
		   row keeps its height. */
		.brand-row {
			display: flex;
			align-items: center;
			gap: var(--space-1);
			margin-top: var(--menu-inset);
			margin-bottom: var(--space-2);
		}
		.brand {
			min-width: 0;
			text-decoration: none;
		}
	}
</style>
