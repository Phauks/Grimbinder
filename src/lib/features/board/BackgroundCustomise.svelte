<script lang="ts">
	import { LayerList } from '#lib/features/background-builder/layer-list.svelte.ts';
	import LayerRows from '#lib/features/background-builder/LayerRows.svelte';
	import LayerSettings from '#lib/features/background-builder/LayerSettings.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import type { BackgroundChoice } from './backgrounds.ts';
	import LayeredPreview from './LayeredPreview.svelte';

	/**
	 * "Customise" for a background made of layers (M201): under the background tiles, whose changes
	 * stay this board's own copy, and on its Workshop page. Always there, so nothing moves, and only
	 * usable while there is one. It opens the layers in a dialog with its own preview; nothing
	 * changes outside it until Confirm.
	 */
	type Layered = Extract<BackgroundChoice, { kind: 'layers' }>;
	interface Props {
		current: BackgroundChoice | undefined;
		onSave: (choice: Layered) => void;
	}
	let { current, onSave }: Props = $props();

	const editable = $derived(current?.kind === 'layers' ? current : undefined);

	let open = $state(false);
	/** The layers being changed, while the dialog is open. */
	let draft = $state.raw<{ name: string; list: LayerList }>();
	const chosen = $derived(draft?.list.chosen?.layer);

	function start() {
		if (!editable) return;
		draft = { name: editable.name, list: new LayerList($state.snapshot(editable.layers)) };
		open = true;
	}

	function confirm() {
		if (draft) onSave({ kind: 'layers', name: draft.name, layers: draft.list.layers });
		open = false;
	}
</script>

<Button variant="quiet" icon="edit" disabled={!editable} onclick={start}>
	{editable ? `Customise ${editable.name}` : 'Customise a background'}
</Button>

<Dialog bind:open title={`Customise ${draft?.name ?? ''}`} size="full">
	{#snippet aside()}
		<div class="preview" data-testid="background-preview">
			{#if draft}<LayeredPreview layers={draft.list.shown} night={draft.list.night} />{/if}
		</div>
	{/snippet}
	{#if draft}
		<LayerRows list={draft.list} />
		{#if chosen}<LayerSettings list={draft.list} layer={chosen} headed />{/if}
	{/if}
	{#snippet actions()}
		<ModalActions
			onCancel={() => (open = false)}
			onConfirm={confirm}
			disabled={!draft?.list.ready}
		/>
	{/snippet}
</Dialog>

<style>
	.preview {
		position: relative;
		width: 100%;
		aspect-ratio: 3 / 2;
		overflow: hidden;
		border-radius: var(--radius-md);
		isolation: isolate;
	}
</style>
