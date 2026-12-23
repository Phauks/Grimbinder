<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import NavAccount from '#lib/features/account/NavAccount.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import AppName from './AppName.svelte';
	import { navDrawer } from './nav-drawer.svelte.ts';
	import NavList from './NavList.svelte';
</script>

<!-- The same destinations as the sidebar, sliding in from the left (phones and game screens).
     Headed with the app's logo, as the sidebar is; the nav keeps "Menu" as its label (2026-10-18). -->
<Dialog bind:open={navDrawer.open} title={t('shell.appName')} size="side" closeButton={false}>
	{#snippet heading()}<AppName />{/snippet}
	{#snippet lead()}
		<!-- Where the hamburger that opened it was, so the same spot closes it. -->
		<IconButton
			icon="menu"
			label={t('shell.navClose')}
			aria-expanded="true"
			onclick={() => (navDrawer.open = false)}
		/>
	{/snippet}
	<nav class="drawer-nav" aria-label={t('shell.navLabel')}>
		<div class="places" {@attach moreGlow} data-own-scroll>
			<NavList onChoose={() => (navDrawer.open = false)} />
		</div>
		<NavAccount sheet onChoose={() => (navDrawer.open = false)} />
	</nav>
</Dialog>

<style>
	/* The account stays at the foot while the places over it scroll. */
	.drawer-nav {
		display: flex;
		flex: 1;
		flex-direction: column;
		min-height: 0;
		padding-top: var(--space-4);
	}
	/* Out into the drawer's side padding and back in, as the dialog's own scroll box is. */
	.places {
		flex: 1;
		min-height: 0;
		margin-inline: calc(-1 * var(--space-3));
		padding: 0 var(--space-3);
		overflow-y: auto;
		overscroll-behavior: contain;
	}
</style>
