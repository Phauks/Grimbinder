<script lang="ts">
	import { resolve } from '$app/paths';
	import { DISCORD_BOT_OPEN } from '#lib/core/discord/open.ts';
	import { TWITCH_OPEN } from '#lib/core/twitch/open.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import DiscordBot from '#lib/features/discord/DiscordBot.svelte';
	import Twitch from '#lib/features/twitch/Twitch.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ListAndPane from '#lib/ui/layout/ListAndPane.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import ExtensionList from './ExtensionList.svelte';
	import { extensionsFor, type Extension } from './extensions.ts';
	import ObsStudio from './ObsStudio.svelte';
	import OwnApp from './OwnApp.svelte';
	import TabletopSimulator from './TabletopSimulator.svelte';

	/**
	 * The services the app works with, a list with the open one's settings beside it (plan M227;
	 * Trevor, 2026-12-31, picked "B, a list with settings beside it"), and on a phone the list,
	 * then a page for each. Each has its own address, to share.
	 */
	let { chosen }: { chosen?: Extension['id'] } = $props();

	let wide = $state(false);
	const extensions = $derived(
		extensionsFor({
			discord: DISCORD_BOT_OPEN || account.admin,
			twitch: TWITCH_OPEN || account.admin
		})
	);
	// Beside the list there is always one open: the first, until another is chosen.
	const open = $derived(chosen ?? (wide ? extensions[0].id : undefined));

	const PANES = {
		discord: DiscordBot,
		twitch: Twitch,
		obs: ObsStudio,
		tabletop: TabletopSimulator,
		own: OwnApp
	} satisfies Record<Extension['id'], unknown>;
	const Pane = $derived(open && PANES[open]);
</script>

<Page fill full crumbs={chosen && [{ label: t('extensions.title'), href: resolve('/extensions') }]}>
	<ListAndPane bind:wide open={!!open} testid="extensions">
		{#snippet list()}<ExtensionList {extensions} current={wide ? open : undefined} />{/snippet}
		{#if Pane}
			{#key open}
				<div class="pane" data-testid="extension" {@attach moreGlow}><Pane /></div>
			{/key}
		{/if}
	</ListAndPane>
</Page>

<style>
	.pane {
		container-type: inline-size;
		min-block-size: 0;
		overflow-y: auto;
		padding: var(--space-4) var(--page-gutter) var(--space-6);
	}
</style>
