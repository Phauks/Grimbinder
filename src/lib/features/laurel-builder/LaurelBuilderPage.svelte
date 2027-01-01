<script lang="ts">
	import {
		frameId,
		laurelFile,
		LAUREL_COLOUR_NAMES,
		LAUREL_COLOURS,
		LAUREL_LAYER_KINDS,
		LAUREL_LAYERS,
		laurelForm,
		type LaurelColour,
		type LaurelFile
	} from '#lib/core/frames/index.ts';
	import LayerBuilder from '#lib/features/layer-builder/LayerBuilder.svelte';
	import { libraryLaurels } from '#lib/features/laurels/library-laurels.svelte.ts';
	import { laurelKey } from '#lib/features/library/library-items.ts';
	import { playerSettings } from '#lib/features/player/player-settings.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import LayerStackMenu from '#lib/ui/builder/LayerStackMenu.svelte';
	import LayerStackRows from '#lib/ui/builder/LayerStackRows.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import SettingSelect from '#lib/ui/settings/SettingSelect.svelte';
	import { laurelDraft as draft, laurelList as list } from './draft.svelte.ts';
	import { LaurelList } from './laurel-list.svelte.ts';
	import LaurelSample from './LaurelSample.svelte';
	import LaurelSettings from './LaurelSettings.svelte';
	import { KIND_ICONS } from './kind-icons.ts';

	/**
	 * Makes a laurel out of layers (plan M245; Trevor, 2027-01-01: "laurels should be more
	 * generalized so they can be more unique", with "Layers and your own shapes"), laid out as the
	 * Background builder is: the layers, the laurel round a seat, and the chosen layer's settings.
	 */
	let colour = $state<LaurelColour>('gold');
	const chosen = $derived(list.chosen?.layer);

	function wear(laurel: LaurelFile) {
		playerSettings.update({ frame: frameId(laurelForm(laurel).id, colour) });
		toast(t('workshop.usedAsLaurel'));
	}
</script>

<LayerBuilder
	{draft}
	saved={libraryLaurels.list}
	words={{
		open: t('laurel-builder.open'),
		openTitle: t('laurel-builder.openTitle'),
		download: t('laurel-builder.download'),
		new: t('laurel-builder.new'),
		clearTitle: t('laurel-builder.clearTitle'),
		notSaved: t('laurel-builder.notSaved')
	}}
	kind="laurel"
	itemKey={laurelKey}
	written={laurelFile}
	use={{ label: t('workshop.useAsLaurel'), icon: 'laurel', run: wear }}
	chosen={chosen && LaurelList.nameOf(chosen)}
	testid="saved-laurels"
>
	{#snippet rows(open)}
		<LayerStackRows
			{list}
			kinds={LAUREL_LAYER_KINDS.map((kind) => ({
				value: kind,
				label: LAUREL_LAYERS[kind].label,
				icon: KIND_ICONS[kind],
				disabled: list.isFull,
				onSelect: () => {
					list.add(kind);
					open();
				}
			}))}
			look={(layer) => ({
				name: LaurelList.nameOf(layer),
				kind: LAUREL_LAYERS[layer.kind].label,
				icon: KIND_ICONS[layer.kind]
			})}
			limit={list.problem ? t('laurel-builder.tooMuch') : ''}
			onopen={open}
			testid="laurel-layers"
		/>
	{/snippet}
	{#snippet sample()}<LaurelSample drawing={list.shown} {colour} />{/snippet}
	{#snippet foot()}
		<div class="colour">
			<SettingSelect
				label={t('laurel-builder.tryIn')}
				value={colour}
				options={(Object.keys(LAUREL_COLOURS) as LaurelColour[]).map((value) => ({
					value,
					label: LAUREL_COLOUR_NAMES[value]
				}))}
				onChange={(value) => (colour = value)}
			/>
		</div>
	{/snippet}
	{#snippet settings(headed)}
		{#if chosen}<LaurelSettings {list} layer={chosen} {headed} />{/if}
	{/snippet}
	{#snippet menu(done)}<LayerStackMenu {list} ondelete={done} />{/snippet}
</LayerBuilder>

<style>
	.colour {
		flex: 1;
		min-width: 0;
	}
</style>
