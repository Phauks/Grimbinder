<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { clockKey } from './library-items.ts';
	import ImportBox from '#lib/features/scripts/ImportBox.svelte';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import LibraryBrowser from './LibraryBrowser.svelte';
	import PreviewToggle from './PreviewToggle.svelte';

	/** The Library: the file manager (`LibraryBrowser`) under its title row. */
	let browser = $state<LibraryBrowser>();
	let makingClock = $state(false);
</script>

<Page
	title={t('library.heading')}
	more={[
		{
			value: 'new-collection',
			label: t('library.newCollection'),
			icon: 'players',
			onSelect: () => browser?.newCollection()
		},
		{
			value: 'new-clock',
			label: t('nomination-clock.new'),
			icon: 'timer',
			onSelect: () => (makingClock = true)
		}
	]}
	fill={browser?.fills()}
>
	{#snippet actions()}
		<!-- Adding scripts lives here, not on Search (Trevor, 2026-10-17). -->
		<ImportBox
			face="icon"
			fileGuide
			onsaved={() => browser?.openAdded()}
			onadded={(added) => browser?.openAdded(added.key)}
		/>
		<PreviewToggle {browser} />
		<!-- Saves the selected item as a file; rests until one is selected (no reflow). -->
		<IconButton
			icon="download"
			label={t('library.download')}
			disabled={!browser?.canDownload()}
			onclick={() => browser?.downloadSelected()}
		/>
	{/snippet}

	<LibraryBrowser bind:this={browser} />
</Page>

{#if makingClock}<LazyDialog
		load={() => import('#lib/features/nomination-clock/ClockMaker.svelte')}
		bind:open={makingClock}
		onsaved={(id: string) => browser?.openAdded(clockKey(id))}
	/>{/if}
