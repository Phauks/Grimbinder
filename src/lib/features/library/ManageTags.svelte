<script lang="ts">
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import NewLabel from './NewLabel.svelte';
	import { byName, labelUses, MAX_LABEL_NAME, nameFree, type Label } from './library-labels.ts';
	import { libraryLabels } from './library-labels.svelte.ts';

	/** Adds, renames and deletes the user's tags, from the sidebar's Tags or the page's ⋯. */
	let { open = $bindable(false) }: { open?: boolean } = $props();
	const tags = $derived(byName(libraryLabels.state.tags));

	let renaming = $state<Label>();
	let renameOpen = $state(false);
	let renameText = $state('');
	const renameOk = $derived(
		!!renaming && nameFree(libraryLabels.state.tags, renameText, renaming.id)
	);
	let deleting = $state<Label>();
	let deleteOpen = $state(false);

	function startRename(tag: Label) {
		renaming = tag;
		renameText = tag.name;
		renameOpen = true;
	}

	function rename() {
		if (!renaming || !renameOk) return;
		libraryLabels.rename('tags', renaming.id, renameText);
		renameOpen = false;
	}
</script>

<Dialog bind:open title={t('library.manageTags')}>
	<ul class="manage" aria-label={t('library.tags')}>
		{#each tags as label (label.id)}
			<li>
				<span class="tag static">{label.name}</span>
				<IconButton
					icon="edit"
					label={t('library.renameNamed', { name: label.name })}
					onclick={() => startRename(label)}
				/>
				<DeleteButton
					label={t('library.deleteNamed', { name: label.name })}
					onclick={() => {
						deleting = label;
						deleteOpen = true;
					}}
				/>
			</li>
		{:else}
			<NoneState as="li" icon="tag" text={t('none.tags')} />
		{/each}
	</ul>
	<NewLabel kind="tags" label={t('library.newTag')} />
</Dialog>

<Dialog bind:open={renameOpen} title={t('library.renameTitle')}>
	<TextField
		label={t('library.name')}
		bind:value={renameText}
		maxlength={MAX_LABEL_NAME}
		oncommit={() => {
			rename();
			return false;
		}}
	/>
	<p class="error" role="status">
		{renameText.trim() !== '' && !renameOk ? t('library.nameTaken') : ''}
	</p>
	{#snippet actions()}
		<ModalActions onCancel={() => (renameOpen = false)} onConfirm={rename} disabled={!renameOk} />
	{/snippet}
</Dialog>

<ConfirmDialog
	bind:open={deleteOpen}
	title={t('library.deleteTagConfirm')}
	danger
	onConfirm={() => deleting && libraryLabels.delete('tags', deleting.id)}
>
	{#if deleting}
		<p>
			{t('library.deleteLabelBody', {
				name: deleting.name,
				count: labelUses(libraryLabels.state, 'tags', deleting.id)
			})}
		</p>
	{/if}
</ConfirmDialog>

<style>
	.manage {
		margin: 0 0 var(--space-3);
		padding: 0;
		list-style: none;
		display: grid;
		gap: var(--space-1);
	}
	.manage li {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto auto;
		align-items: center;
		gap: var(--space-1);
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
		font-family: var(--font-control);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.error {
		margin: var(--space-1) 0 0;
		min-height: 1.2em;
		font-size: 0.85rem;
		color: var(--evil-text);
	}
</style>
