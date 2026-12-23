<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import { TOP_FOLDER } from './drag-to-folder.ts';
	import { folderPath } from './library-labels.ts';
	import { libraryLabels } from './library-labels.svelte.ts';

	/**
	 * Where the list is in the folders, like a file manager's path bar: a breadcrumb back up,
	 * each step also a place to drop a dragged item.
	 */
	interface Props {
		/** The open folder; the top level when none. */
		current?: string;
	}

	let { current = $bindable() }: Props = $props();
	const path = $derived(folderPath(libraryLabels.state, current));
	// A folder deleted elsewhere: back to the top level.
	const inside = $derived(path.at(-1));
</script>

<nav aria-label={t('library.folderPath')}>
	<ol>
		<li>
			{#if inside}
				<!-- A home icon saves room for the folders after it (Trevor, 2026-10-18). -->
				<button
					type="button"
					class="crumb root"
					data-drop-folder={TOP_FOLDER}
					title={t('library.home')}
					onclick={() => (current = undefined)}
					><Icon name="home" /><span class="visually-hidden">{t('library.home')}</span></button
				>
			{:else}
				<span class="crumb" aria-current="location">{t('library.home')}</span>
			{/if}
		</li>
		{#each path as folder (folder.id)}
			<li>
				<span class="sep" aria-hidden="true">/</span>
				{#if folder.id === inside?.id}
					<span class="crumb" aria-current="location">{folder.name}</span>
				{:else}
					<button
						type="button"
						class="crumb"
						data-drop-folder={folder.id}
						onclick={() => (current = folder.id)}>{folder.name}</button
					>
				{/if}
			</li>
		{/each}
	</ol>
</nav>

<style>
	nav {
		min-width: 0;
	}
	ol {
		margin: 0;
		padding: 0;
		list-style: none;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
	}
	li {
		display: flex;
		align-items: center;
		min-width: 0;
	}
	.sep {
		padding-inline: var(--space-1);
		color: var(--on-surface-muted);
	}
	.crumb {
		display: inline-flex;
		align-items: center;
		min-height: var(--tap-target);
		padding: 0 var(--space-1);
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		font-weight: 600;
		overflow-wrap: anywhere;
	}
	.root {
		justify-content: center;
		min-width: var(--tap-target);
	}
	button.crumb {
		color: var(--accent);
		cursor: pointer;
		text-decoration: underline;
	}
</style>
