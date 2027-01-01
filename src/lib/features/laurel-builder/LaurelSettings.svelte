<script lang="ts">
	import {
		LAUREL_LAYERS,
		MAX_LAUREL_LAYER_NAME,
		type LaurelLayer
	} from '#lib/core/frames/index.ts';
	import ParamRows from '#lib/features/board/ParamRows.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import LayerStackMenu from '#lib/ui/builder/LayerStackMenu.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import { LaurelList } from './laurel-list.svelte.ts';
	import ShapePicker from './ShapePicker.svelte';

	/** The chosen layer's name, its shape if it draws one, and every setting of its kind. */
	interface Props {
		list: LaurelList;
		layer: LaurelLayer;
		/** Under its own heading with its menu, where no sheet's title says which layer it is. */
		headed: boolean;
	}
	let { list, layer, headed }: Props = $props();
</script>

<div class="settings" data-testid="layer-settings">
	{#if headed}
		<div class="head">
			<h2>{LaurelList.nameOf(layer)}</h2>
			<LayerStackMenu {list} />
		</div>
	{/if}
	<TextField
		label={t('layers.layerName')}
		maxlength={MAX_LAUREL_LAYER_NAME}
		bind:value={() => layer.name ?? '', (name) => list.change({ name })}
	/>
	{#if layer.shape !== undefined}<ShapePicker {list} shape={layer.shape} />{/if}
	<div>
		<ParamRows
			params={LAUREL_LAYERS[layer.kind].params}
			values={layer.params}
			onChange={(params) => list.change({ params })}
		/>
	</div>
</div>

<style>
	.settings {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-4);
	}
	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}
	h2 {
		margin: 0;
		font-size: 1rem;
	}
</style>
