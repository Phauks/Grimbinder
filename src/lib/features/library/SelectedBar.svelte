<script lang="ts">
	import { reportError } from '#lib/features/errors/report.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Chip from '#lib/ui/primitives/Chip.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import { folderChoices, NO_FOLDER } from './folder-choices.ts';
	import type { LibraryContents } from './library-contents.svelte.ts';
	import { byName } from './library-labels.ts';
	import { libraryLabels } from './library-labels.svelte.ts';
	import NewLabel from './NewLabel.svelte';
	import { removable, removeItem } from './remove-item.ts';

	/**
	 * Select several (Trevor, 2026-12-23, with option A): how many items are ticked, and Move,
	 * Tags and Delete for all of them at once.
	 */
	interface Props {
		/** The ticked items still in the Library. */
		keys: readonly string[];
		contents: LibraryContents;
		/** Ends Select several. */
		onclose: () => void;
	}

	let { keys, contents, onclose }: Props = $props();
	const none = $derived(keys.length === 0);

	let moving = $state(false);
	let folder = $state(NO_FOLDER);
	function startMove() {
		const [first] = keys;
		folder = libraryLabels.for(first).folder ?? NO_FOLDER;
		moving = true;
	}
	function move() {
		for (const key of keys) {
			libraryLabels.setFolder(key, folder === NO_FOLDER ? undefined : folder);
		}
		moving = false;
		onclose();
	}

	let tagging = $state(false);
	const tags = $derived(byName(libraryLabels.state.tags));
	const has = (key: string, tag: string) => libraryLabels.for(key).tags.includes(tag);
	/** On only while every ticked item carries it; a tap then takes it off them all. */
	const onAll = (tag: string) => keys.every((key) => has(key, tag));
	function toggleTag(tag: string) {
		const all = onAll(tag);
		for (const key of keys) if (has(key, tag) === all) libraryLabels.toggleTag(key, tag);
	}

	let deleting = $state(false);
	const going = $derived(keys.filter(removable));
	async function remove() {
		const all = [...going];
		onclose();
		for (const key of all) {
			try {
				await removeItem(key, contents);
			} catch (e) {
				reportError(e, { area: 'library' });
			}
		}
	}
</script>

<div class="box">
	<div
		class="bar"
		role="group"
		aria-label={t('library.selected.label')}
		data-testid="library-selected"
	>
		<IconButton icon="close" label={t('library.selected.done')} onclick={onclose} />
		<strong role="status">{t('library.selected.count', { count: keys.length })}</strong>
		<span class="actions">
			<Button icon="move" disabled={none} onclick={startMove}>{t('library.action.move')}</Button>
			<Button icon="tag" disabled={none} onclick={() => (tagging = true)}
				>{t('library.tags')}</Button
			>
			<DeleteButton
				label={t('library.selected.deleteButton', { count: going.length })}
				disabled={going.length === 0}
				onclick={() => (deleting = true)}
			/>
		</span>
	</div>
</div>

<Dialog bind:open={moving} title={t('library.selected.move', { count: keys.length })}>
	<Select
		label={t('library.moveTo')}
		value={folder}
		options={folderChoices(libraryLabels.state)}
		onChange={(value) => (folder = value)}
	/>
	{#snippet actions()}
		<ModalActions onCancel={() => (moving = false)} onConfirm={move} />
	{/snippet}
</Dialog>

<Dialog bind:open={tagging} title={t('library.selected.tag', { count: keys.length })}>
	<div class="tags" role="group" aria-label={t('library.tags')}>
		{#each tags as tag (tag.id)}
			<Chip pressed={onAll(tag.id)} onclick={() => toggleTag(tag.id)}>{tag.name}</Chip>
		{/each}
	</div>
	<NewLabel kind="tags" label={t('library.newTag')} onadd={toggleTag} />
</Dialog>

<ConfirmDialog
	bind:open={deleting}
	title={t('library.selected.delete', { count: going.length })}
	danger
	onConfirm={() => void remove()}
>
	<p>{t('library.selected.deleteBody', { count: going.length })}</p>
	{#if going.length < keys.length}<p>{t('library.selected.keepsCards')}</p>{/if}
</ConfirmDialog>

<style>
	.box {
		container-type: inline-size;
		min-width: 0;
	}
	.bar {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-height: var(--tap-target);
		min-width: 0;
	}
	.actions {
		display: flex;
		gap: var(--space-2);
		margin-inline-start: auto;
	}
	strong {
		white-space: nowrap;
	}
	/* A phone: words alone, so the bar stays one line and the list doesn't move. */
	@container (max-width: 28rem) {
		.bar {
			gap: var(--space-1);
		}
		.actions {
			gap: var(--space-1);
		}
		.actions :global(.button .icon) {
			display: none;
		}
		.actions :global(.button) {
			padding-inline: var(--space-2);
		}
	}
	.tags {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		margin-bottom: var(--space-3);
	}
</style>
