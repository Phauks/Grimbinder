<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ImportBox from '#lib/features/scripts/ImportBox.svelte';
	import type { Imported } from '#lib/features/scripts/imported.ts';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import LibraryBrowser from './LibraryBrowser.svelte';
	import PreviewToggle from './PreviewToggle.svelte';

	/** The Library: the file manager (`LibraryBrowser`) under its title row. */
	let browser = $state<LibraryBrowser>();

	/** Opens what Import added: a game in the Game designer, which holds this device's games. */
	function onadded(added: Imported) {
		if (added.kind === 'game')
			// eslint-disable-next-line svelte/no-navigation-without-resolve -- the path is resolved; only the hash is added
			void goto(`${resolve('/build-mode')}#edit=${encodeURIComponent(added.id)}`);
		else browser?.openAdded(added.key);
	}
</script>

<Page
	title={t('library.heading')}
	more={[
		{
			value: 'new-collection',
			label: t('library.newCollection'),
			icon: 'players',
			onSelect: () => browser?.newCollection()
		}
	]}
	fill={browser?.fills()}
>
	{#snippet actions()}
		<!-- Adding scripts lives here, not on Search (Trevor, 2026-10-17). -->
		<ImportBox face="icon" onsaved={() => browser?.openAdded()} {onadded} />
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
