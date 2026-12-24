<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import AddMenu from './AddMenu.svelte';
	import LibraryBrowser from './LibraryBrowser.svelte';
	import ManageTags from './ManageTags.svelte';
	import PreviewToggle from './PreviewToggle.svelte';

	/** The Library: the file manager (`LibraryBrowser`) under its title row. */
	let browser = $state<LibraryBrowser>();
	let managingTags = $state(false);
</script>

<Page
	title={t('library.heading')}
	more={[
		{
			value: 'select',
			label: t('library.selectSeveral'),
			icon: 'selectedOnly',
			onSelect: () => browser?.selectSeveral()
		},
		{
			value: 'tags',
			label: t('library.manageTags'),
			icon: 'tag',
			onSelect: () => (managingTags = true)
		}
	]}
	fill={browser?.fills()}
	full
>
	{#snippet actions()}
		<AddMenu {browser} />
		<PreviewToggle {browser} />
	{/snippet}

	<LibraryBrowser bind:this={browser} />
</Page>

<ManageTags bind:open={managingTags} />
