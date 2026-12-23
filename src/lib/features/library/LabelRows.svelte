<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Chip from '#lib/ui/primitives/Chip.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import NewLabel from './NewLabel.svelte';
	import { folderChoices, NO_FOLDER } from './folder-choices.ts';
	import { byName } from './library-labels.ts';
	import { libraryLabels } from './library-labels.svelte.ts';

	/**
	 * An item's folder and tags, as `dt`/`dd` rows of its details (any kind of item). Moving
	 * works here without dragging.
	 */
	interface Props {
		/** The item's key (library-items.ts). */
		itemKey: string;
	}

	let { itemKey }: Props = $props();

	const labels = $derived(libraryLabels.for(itemKey));
	const tags = $derived(byName(libraryLabels.state.tags));
	const folderOptions = $derived(folderChoices(libraryLabels.state));
</script>

<dt class="term folder">{t('library.folder')}</dt>
<dd class="value" data-testid="script-labels">
	<Select
		label={t('library.folder')}
		hideLabel
		value={labels.folder ?? NO_FOLDER}
		options={folderOptions}
		onChange={(value) => libraryLabels.setFolder(itemKey, value === NO_FOLDER ? undefined : value)}
	/>
</dd>
<dt class="term tags">{t('library.tags')}</dt>
<dd class="value">
	{#if tags.length}<div class="toggles" role="group" aria-label={t('library.tags')}>
			{#each tags as tag (tag.id)}
				<Chip
					pressed={labels.tags.includes(tag.id)}
					onclick={() => libraryLabels.toggleTag(itemKey, tag.id)}>{tag.name}</Chip
				>
			{/each}
		</div>{/if}
	<NewLabel
		kind="tags"
		label={t('library.newTag')}
		onadd={(id) => libraryLabels.toggleTag(itemKey, id)}
	/>
</dd>

<style>
	/* Rows of the details' main info, styled as its own rows are. */
	.term {
		color: var(--on-surface-muted);
	}
	/* Level with the drop-down and the first row of tags. */
	.folder {
		align-self: center;
	}
	.tags {
		line-height: var(--tap-target);
	}
	.value {
		margin: 0;
		min-width: 0;
	}
	.toggles {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		margin-bottom: var(--space-2);
	}
</style>
