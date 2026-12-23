<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import FolderNameDialog from './FolderNameDialog.svelte';
	import { folderAndDescendants, folderPath, nameFree, siblings } from './library-labels.ts';
	import { folderChoices, NO_FOLDER } from './folder-choices.ts';
	import { libraryLabels } from './library-labels.svelte.ts';

	/**
	 * Renames, moves or deletes a folder from where it is listed: its row's ⋯, or F2 (Trevor,
	 * 2026-10-18: "from outside the folder"). Deleting one moves what it holds up a level.
	 */
	let id = $state<string>();
	let renaming = $state(false);
	let moving = $state(false);
	let deleting = $state(false);

	const labels = $derived(libraryLabels.state);
	const folder = $derived(labels.folders.find((f) => f.id === id));

	export function rename(of: string) {
		id = of;
		renaming = true;
	}
	export function move(of: string) {
		id = of;
		moveTo = folder?.parent ?? NO_FOLDER;
		moving = true;
	}
	export function remove(of: string) {
		id = of;
		deleting = true;
	}

	let moveTo = $state(NO_FOLDER);
	const target = $derived(moveTo === NO_FOLDER ? undefined : moveTo);
	const options = $derived.by(() => {
		const inside = folder ? folderAndDescendants(labels, folder.id) : new Set<string>();
		return folderChoices(labels).filter(({ value }) => !inside.has(value));
	});
	const moveOk = $derived(
		!!folder &&
			target !== folder.parent &&
			nameFree(siblings(labels, 'folders', target), folder.name, folder.id)
	);
	function confirmMove() {
		if (!folder || !moveOk) return;
		libraryLabels.moveFolder(folder.id, target);
		moving = false;
	}
	const parentName = $derived(
		folder?.parent
			? folderPath(labels, folder.parent)
					.map((f) => f.name)
					.join(' / ')
			: t('library.home')
	);
</script>

<FolderNameDialog bind:open={renaming} folder={id} />

<Dialog bind:open={moving} title={folder ? t('library.moveNamed', { name: folder.name }) : ''}>
	<Select
		label={t('library.moveTo')}
		value={moveTo}
		{options}
		onChange={(value) => (moveTo = value)}
	/>
	<p class="error" role="status">
		{folder && target !== folder.parent && !moveOk ? t('library.nameTaken') : ''}
	</p>
	{#snippet actions()}
		<ModalActions onCancel={() => (moving = false)} onConfirm={confirmMove} disabled={!moveOk} />
	{/snippet}
</Dialog>

<ConfirmDialog
	bind:open={deleting}
	title={t('library.deleteFolderConfirm')}
	danger
	onConfirm={() => folder && libraryLabels.delete('folders', folder.id)}
>
	{#if folder}
		<p>{t('library.deleteFolderBody', { name: folder.name, parent: parentName })}</p>
	{/if}
</ConfirmDialog>

<style>
	.error {
		margin: var(--space-1) 0 0;
		min-height: 1.2em;
		font-size: 0.85rem;
		color: var(--evil-text);
	}
</style>
