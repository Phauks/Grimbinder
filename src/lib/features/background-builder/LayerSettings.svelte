<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { ShaderSource } from '#lib/core/backgrounds/shader-layer.ts';
	import {
		groupsOf,
		LAYER_TIMES,
		MAX_LAYER_NAME,
		type Layer
	} from '#lib/core/backgrounds/layers.ts';
	import ParamRows from '#lib/features/board/ParamRows.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import SettingSelect from '#lib/ui/settings/SettingSelect.svelte';
	import SettingHeading from '#lib/ui/settings/SettingHeading.svelte';
	import { LayerList } from './layer-list.svelte.ts';
	import LayerMenu from './LayerMenu.svelte';
	import PictureInput from './PictureInput.svelte';

	/** The chosen layer's name, its picture if it is one, and every setting of its kind. */
	interface Props {
		list: LayerList;
		layer: Layer;
		/** Under its own heading with its menu, where no sheet's title says which layer it is. */
		headed?: boolean;
		/** On the builder, a shader's code and settings; elsewhere only its settings are shown. */
		shaderEditor?: Snippet<[ShaderSource]>;
	}
	let { list, layer, headed = false, shaderEditor }: Props = $props();
	let pictures = $state<PictureInput>();
	const shows = $derived(layer.shows ?? 'always');
</script>

<div class="settings" data-testid="layer-settings">
	{#if headed}
		<div class="head">
			<h2>{LayerList.nameOf(layer)}</h2>
			<LayerMenu {list} />
		</div>
	{/if}
	<TextField
		label={t('background-builder.layerName')}
		maxlength={MAX_LAYER_NAME}
		bind:value={() => layer.name, (name) => list.change({ name })}
	/>
	<SettingSelect
		label={t('background-builder.shows')}
		value={shows}
		options={(['always', ...LAYER_TIMES] as const).map((value) => ({
			value,
			label: t(`background-builder.shows.${value}`)
		}))}
		onChange={(value) => list.change({ shows: LAYER_TIMES.find((time) => time === value) })}
	/>
	{#if layer.kind === 'picture'}
		<Button variant="quiet" icon="layerPicture" onclick={() => pictures?.ask()}
			>{t('background-builder.otherPicture')}</Button
		>
		<PictureInput bind:this={pictures} onpick={(picture) => list.change({ picture })} />
	{/if}
	{#if shaderEditor && layer.shader}
		{@render shaderEditor(layer.shader)}
	{:else}
		{#each groupsOf(layer) as { heading, params } (heading)}
			<div>
				<SettingHeading title={heading} first />
				<ParamRows
					{params}
					values={layer.params}
					onChange={(changed) => list.change({ params: changed })}
				/>
			</div>
		{/each}
	{/if}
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
		color: var(--heading);
		font-size: 1rem;
	}
</style>
