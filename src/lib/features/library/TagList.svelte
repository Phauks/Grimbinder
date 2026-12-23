<script lang="ts">
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Collapsible from '#lib/ui/primitives/Collapsible.svelte';
	import ManageTags from './ManageTags.svelte';
	import NewLabel from './NewLabel.svelte';
	import { byName } from './library-labels.ts';
	import { libraryLabels } from './library-labels.svelte.ts';

	/**
	 * The user's tags in the Library's sidebar (Trevor, 2026-10-18: tags in "the left side bar
	 * of the file nav"): tap one to show what carries it. Kept compact (Trevor, 2026-10-18: "it
	 * is so big"): New tag and Manage tags sit in the heading and open dialogs.
	 */
	interface Props {
		/** The tags the list is filtered by: items carrying every one. */
		filter?: string[];
	}

	let { filter = $bindable([]) }: Props = $props();

	const tags = $derived(byName(libraryLabels.state.tags));
	let adding = $state(false);
	let managing = $state(false);

	function toggle(id: string) {
		filter = filter.includes(id) ? filter.filter((f) => f !== id) : [...filter, id];
	}
</script>

<Collapsible title={t('library.tags')} storageKey="library-tags">
	{#snippet aside()}
		<IconButton icon="add" label={t('library.newTag')} onclick={() => (adding = true)} />
		<IconButton icon="more" label={t('library.manageTags')} onclick={() => (managing = true)} />
	{/snippet}
	<!-- Wrapped chips, one tap each to filter; renaming and deleting wait in Manage tags. -->
	<ul class="tags" aria-label={t('library.tags')}>
		{#each tags as label (label.id)}
			<li>
				<button
					type="button"
					class="tag"
					aria-pressed={filter.includes(label.id)}
					onclick={() => toggle(label.id)}>{label.name}</button
				>
			</li>
		{:else}
			<NoneState as="li" icon="tag" text={t('none.tags')} />
		{/each}
	</ul>
</Collapsible>

<Dialog bind:open={adding} title={t('library.newTag')}>
	<NewLabel kind="tags" label={t('library.newTag')} onadd={() => (adding = false)} />
</Dialog>

<ManageTags bind:open={managing} />

<style>
	/* A folded group: its list keeps its place in the markup, out of view. */
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.tags {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1);
	}
	.tags li {
		max-width: 100%;
	}
	/* The tag's own look, in the font its name was typed in (Trevor, 2026-10-18). */
	.tag {
		display: inline-flex;
		align-items: center;
		justify-self: start;
		max-width: 100%;
		min-height: var(--tap-target);
		padding: 0 var(--space-3);
		border: var(--card-border);
		border-radius: var(--radius-full);
		background: transparent;
		color: inherit;
		font: inherit;
		font-family: var(--font-control);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		cursor: pointer;
	}
	.tag[aria-pressed='true'] {
		border-color: var(--accent);
		background: var(--accent);
		color: var(--on-accent);
	}
</style>
