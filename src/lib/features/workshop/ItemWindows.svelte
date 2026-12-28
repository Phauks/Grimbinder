<script lang="ts">
	import type { WorkshopPage } from '#lib/core/workshop/workshop.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ItemAdmin from './ItemAdmin.svelte';
	import ItemFiles from './ItemFiles.svelte';
	import WorkshopNumbers from './WorkshopNumbers.svelte';

	/**
	 * The windows an item's page opens over itself: a version's files, and for whoever runs the
	 * item its Statistics and Manage.
	 */
	interface Props {
		id: string;
		page: WorkshopPage | undefined;
		/** Works on it, or is one of the app's admins. */
		administers: boolean;
		statistics: boolean;
		manage: boolean;
		files: boolean;
		/** The version whose files are on show. */
		version: number;
		onHidden: (hidden: boolean) => void;
		onPicked: (picked: number | undefined) => void;
		onChanged: () => Promise<void>;
		/** They stopped working on it. */
		onLeft: () => void;
	}
	let {
		id,
		page,
		administers,
		statistics = $bindable(),
		manage = $bindable(),
		files = $bindable(),
		version,
		onHidden,
		onPicked,
		onChanged,
		onLeft
	}: Props = $props();

	/**
	 * The page as the windows last had it: they outlive it for a moment when it goes (leaving an
	 * item reloads the page), and must still have something to read.
	 */
	let kept: WorkshopPage | undefined;
	const held = $derived.by(() => {
		if (page) kept = page;
		return kept;
	});
</script>

{#if held && administers}
	<Dialog bind:open={statistics} title={t('workshop.numbers')} size="full">
		{#if statistics}<WorkshopNumbers {id} />{/if}
	</Dialog>
	<Dialog bind:open={manage} title={t('workshop.manage')} size="wide">
		<ItemAdmin page={held} {onHidden} {onPicked} {onChanged} {onLeft} />
	</Dialog>
{/if}

{#if held && version}
	<ItemFiles item={held.item} {version} bind:open={files} />
{/if}
