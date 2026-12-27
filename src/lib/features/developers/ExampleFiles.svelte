<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import FileView from '#lib/ui/primitives/FileView.svelte';

	/** Files of an example one under the other, each to copy or download. */
	interface Props {
		files: readonly { title: string; text: string; name: string; type?: string }[];
	}
	let { files }: Props = $props();
</script>

<div class="example" data-testid="api-example">
	{#each files as { title, text, name, type } (name)}
		<FileView
			{title}
			{text}
			fileName={name}
			{type}
			copyLabel={t('developers.copy')}
			downloadLabel={t('developers.download')}
		/>
	{/each}
</div>

<style>
	.example {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-4);
	}
</style>
