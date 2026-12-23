<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import LabelRows from './LabelRows.svelte';

	/** An item's folder and tags, from its row's ⋯; each choice is kept as it is made. */
	let { open = $bindable(false), itemKey }: { open?: boolean; itemKey: string } = $props();
</script>

<Dialog bind:open title={t('library.action.labels')}>
	<dl><LabelRows {itemKey} /></dl>
</Dialog>

<style>
	dl {
		margin: 0;
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		gap: var(--space-2) var(--space-3);
		align-items: center;
	}
	dl > :global(dt) {
		color: var(--on-surface-muted);
	}
	dl > :global(dd) {
		margin: 0;
	}
</style>
