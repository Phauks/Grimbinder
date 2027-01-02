<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { navDrawer } from './nav-drawer.svelte.ts';
	import { onDestroy, untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import { channelNow } from '#lib/features/voice-channels/channel-now.svelte.ts';
	import { roomNow } from '#lib/features/room/room-now.svelte.ts';
	import { page } from '$app/state';
	import { showsAppShell } from './shell.ts';
	import NavAccount from '#lib/features/account/NavAccount.svelte';
	import AppName from './AppName.svelte';
	import NavList from './NavList.svelte';
	import NavMenuButton from './NavMenuButton.svelte';

	// Lets the hamburger act on this sidebar rather than the drawer while it is on the page.
	// Set before the page renders, so its title row knows at once whether to carry the
	// hamburger (no jump on the first frame).
	navDrawer.sidebarMounted = true;
	/** The hamburger brought it back, rather than the app opening with it. */
	let opened = $state(untrack(() => navDrawer.hidden));
	$effect(() => {
		if (navDrawer.hidden) opened = true;
	});
	onDestroy(() => (navDrawer.sidebarMounted = false));
	const channel = $derived(channelNow.call);
	/** The Room's own screen has all of it. */
	const RoomBar = $derived(roomNow.shown && showsAppShell(page.data) && roomNow.parts?.Bar);
</script>

<!-- The left sidebar on wide screens. There is no app header (2026-10-22): the app's
     name and the hamburger that closes it head the sidebar, and Settings and the account end it. -->
{#if !navDrawer.hidden}
	<nav class="app-nav" aria-label={t('shell.navLabel')}>
		<div class="column">
			<div class="brand-row">
				<NavMenuButton />
				<a class="brand" href={resolve('/')}
					><AppName moment={opened ? 'menuOpens' : 'appOpens'} pressable /></a
				>
			</div>
			<NavList />
			{#if navDrawer.wide && channel?.held?.main && channel.place}
				{#await import('#lib/features/voice-channels/ChannelBar.svelte') then { default: ChannelBar }}<ChannelBar
						held={channel.held}
						call={channel.held.main}
						place={channel.place}
					/>{/await}
			{:else if navDrawer.wide && RoomBar && roomNow.room}
				{#key roomNow.room}<RoomBar room={roomNow.room} />{/key}
			{/if}
			<NavAccount />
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
			width: calc(16 * var(--u));
			border-right: 1px solid var(--border);
			/* The game's pane's own colour, on the other side of the screen. */
			background: var(--dialog-background, var(--surface));
		}
		/* The menu stays in view while the page scrolls; what is too long in it scrolls inside. */
		.column {
			position: sticky;
			top: var(--app-top);
			display: flex;
			flex-direction: column;
			height: calc(100dvh - var(--app-top));
			padding: var(--menu-inset);
		}
		/* Ends above a bar pinned to the screen's foot (base.css), which would cover its buttons. */
		:global(body:has(.pinned-bottom)) .column {
			height: calc(100dvh - var(--app-top) - var(--pinned-room) - env(safe-area-inset-bottom));
		}
		/* The app's logo beside the hamburger, the same size and spot as in a game's top bar (GameLogo;
		   Trevor, 2026-12-24), no taller than it, so the row keeps its height. */
		.brand-row {
			display: flex;
			align-items: center;
			gap: var(--menu-gap);
			margin-bottom: var(--space-2);
		}
		.brand {
			display: flex;
			align-items: center;
			min-width: 0;
			text-decoration: none;
		}
	}
</style>
