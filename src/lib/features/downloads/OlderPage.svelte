<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { thisPlatform } from '#lib/features/voice/call-media.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Crumbs from '#lib/ui/layout/Crumbs.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import type { PastVersion } from './kept.ts';
	import OpenIt from './OpenIt.svelte';
	import { readOlder } from './ours.ts';
	import VersionList from './VersionList.svelte';

	/**
	 * Every version of our own app before the newest, newest first (Trevor, 2026-12-27: "Move older
	 * downloads to a different page").
	 */
	const computer = thisPlatform() === 'desktop';
	let older = $state<PastVersion[]>();
	let asked = $state(false);
	let openIt = $state<OpenIt>();
	onMount(async () => {
		if (computer) older = await readOlder();
		asked = true;
	});
</script>

<Page title={t('downloads.older')}>
	{#snippet subtitle()}
		<Crumbs crumbs={[{ label: t('shell.navDownloads'), href: resolve('/downloads') }]} />
	{/snippet}
	{#if older?.length}
		<VersionList checksums versions={older} download={(file) => void openIt?.download(file)} />
	{:else if asked}
		<NoneState
			fill
			icon="download"
			text={t(!computer ? 'downloads.onIt' : older ? 'downloads.olderNone' : 'downloads.olderCant')}
		/>
	{/if}
</Page>

<OpenIt bind:this={openIt} />
