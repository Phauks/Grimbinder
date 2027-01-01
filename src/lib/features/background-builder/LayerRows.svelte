<script lang="ts">
	import { LAYER_KINDS, LAYERS } from '#lib/core/backgrounds/layers.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import LayerStackRows from '#lib/ui/builder/LayerStackRows.svelte';
	import { LayerList } from './layer-list.svelte.ts';
	import { LAYER_ICONS } from './layer-look.ts';
	import PictureInput from './PictureInput.svelte';

	/** A background's layers; adding a picture asks for it first. */
	interface Props {
		list: LayerList;
		/** Told when a layer is pressed or added, to open its settings where they aren't beside. */
		onopen?: () => void;
	}
	let { list, onopen }: Props = $props();
	let pictures = $state<PictureInput>();
</script>

<LayerStackRows
	{list}
	kinds={LAYER_KINDS.map((kind) => ({
		value: kind,
		label: LAYERS[kind].label,
		icon: LAYER_ICONS[kind],
		disabled: list.full(kind),
		onSelect: () => {
			if (kind === 'picture') pictures?.ask();
			else {
				list.add(kind);
				onopen?.();
			}
		}
	}))}
	look={(layer) => ({
		name: LayerList.nameOf(layer),
		kind: LAYERS[layer.kind].label,
		icon: LAYER_ICONS[layer.kind]
	})}
	limit={list.limit ? t(`background-builder.limit.${list.limit}`) : ''}
	{onopen}
	testid="background-layers"
/>
<PictureInput
	bind:this={pictures}
	onpick={(picture) => {
		list.add('picture', picture);
		onopen?.();
	}}
/>
