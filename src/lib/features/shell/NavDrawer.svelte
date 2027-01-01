<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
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
	{#snippet heading()}<AppName moment="menuOpens" pressable />{/snippet}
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
		<NavList onChoose={() => (navDrawer.open = false)} />
		<NavAccount sheet onChoose={() => (navDrawer.open = false)} />
	</nav>
</Dialog>

<style>
	.drawer-nav {
		display: flex;
		flex-direction: column;
		height: 100%;
		padding-top: var(--space-2);
	}
</style>
