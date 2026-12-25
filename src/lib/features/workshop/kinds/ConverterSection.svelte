<script lang="ts">
	import { readConverterFile, type ConverterFile } from '#lib/core/converters/converter-file.ts';
	import PairList from '#lib/features/converters/PairList.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { fetchItemFile } from '../workshop-api.ts';
	import type { KindSectionProps } from './kind-view.ts';

	/** A converter's pairs on its Workshop page, read from its newest file uncounted. */
	let { id, item }: KindSectionProps = $props();

	let converter = $state.raw<ConverterFile | undefined>();
	$effect(() => {
		const itemId = id;
		converter = undefined;
		void (async () => {
			try {
				const read = readConverterFile((await fetchItemFile(itemId)).file);
				if (read.ok && itemId === id) converter = read.converter;
			} catch {
				// The pairs stay "None"; Download says what went wrong.
			}
		})();
	});
</script>

<PageSection title={t('converters.pairs')} count={item.count}>
	{#if converter}
		<PairList {converter} />
	{:else}
		<NoneState icon="convert" text={t('none.characters')} />
	{/if}
</PageSection>
