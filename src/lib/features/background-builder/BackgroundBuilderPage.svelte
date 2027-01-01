<script lang="ts">
	import type { ShaderSource } from '#lib/core/backgrounds/shader-layer.ts';
	import { libraryBackgrounds } from '#lib/features/board/library-backgrounds.svelte.ts';
	import { useBackground } from '#lib/features/board/use-background.ts';
	import LayerBuilder from '#lib/features/layer-builder/LayerBuilder.svelte';
	import { backgroundKey } from '#lib/features/library/library-items.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import LayerStackMenu from '#lib/ui/builder/LayerStackMenu.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import BoardSample from './BoardSample.svelte';
	import { backgroundDraft as draft, backgroundList as list } from './draft.svelte.ts';
	import { LayerList } from './layer-list.svelte.ts';
	import LayerRows from './LayerRows.svelte';
	import LayerSettings from './LayerSettings.svelte';
	import ShaderSettings from './ShaderSettings.svelte';

	/**
	 * Makes a board background out of layers (M201; Trevor, 2026-12-25: "I want ppl to have the
	 * tools to have truly custom backgrounds and graphics"): the layers, the background on a
	 * board, and the chosen layer's settings.
	 */
	let seats = $state(true);
	const chosen = $derived(list.chosen?.layer);
	const saved = $derived(libraryBackgrounds.list.filter((b) => b.scene.kind === 'layers'));
</script>

{#snippet shaderEditor(shader: ShaderSource)}
	{#if chosen}<ShaderSettings {list} layer={chosen} {shader} />{/if}
{/snippet}

<LayerBuilder
	{draft}
	{saved}
	words={{
		open: t('background-builder.open'),
		openTitle: t('background-builder.openTitle'),
		download: t('background-builder.download'),
		new: t('background-builder.new'),
		clearTitle: t('background-builder.clearTitle'),
		notSaved: t('background-builder.notSaved')
	}}
	kind="background"
	itemKey={backgroundKey}
	use={{
		label: t('workshop.useOnBoard'),
		icon: 'boardSettings',
		run: (file) => void useBackground(file)
	}}
	chosen={chosen && LayerList.nameOf(chosen)}
	testid="saved-backgrounds"
>
	{#snippet rows(open)}<LayerRows {list} onopen={open} />{/snippet}
	{#snippet sample()}<BoardSample layers={list.shown} night={list.night} {seats} />{/snippet}
	{#snippet foot()}
		<Toggle label={t('background-builder.seats')} checked={seats} onChange={(on) => (seats = on)} />
	{/snippet}
	{#snippet settings(headed)}
		{#if chosen}<LayerSettings {list} layer={chosen} {headed} {shaderEditor} />{/if}
	{/snippet}
	{#snippet menu(done)}<LayerStackMenu {list} ondelete={done} />{/snippet}
</LayerBuilder>
