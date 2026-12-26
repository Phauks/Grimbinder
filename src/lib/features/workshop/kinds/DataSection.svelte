<script lang="ts">
	import { readDataPack, type DataPack } from '#lib/core/word-games/data-pack.ts';
	import PackContents from '#lib/features/word-games/PackContents.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { fetchItemFile } from '../workshop-api.ts';
	import type { KindSectionProps } from './kind-view.ts';

	/** A data pack's lists and questions on its Workshop page, read from its newest file uncounted. */
	let { id, item }: KindSectionProps = $props();
	const count = $derived(item.count);

	let pack = $state.raw<DataPack | undefined>();
	$effect(() => {
		const itemId = id;
		pack = undefined;
		void (async () => {
			try {
				const read = readDataPack((await fetchItemFile(itemId)).file);
				if (read.ok && itemId === id) pack = read.pack;
			} catch {
				// The contents stay "None"; Download says what went wrong.
			}
		})();
	});
</script>

<PageSection title={t('workshop.fact.entries')} {count}>
	{#if pack}
		<PackContents {pack} />
	{:else}
		<NoneState icon="hide" text={t('none.dataPack')} />
	{/if}
</PageSection>
