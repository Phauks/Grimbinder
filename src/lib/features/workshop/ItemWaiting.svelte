<script lang="ts">
	import type { WorkshopItem } from '#lib/core/workshop/workshop.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import WaitingRows from '#lib/ui/layout/WaitingRows.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import Placeholder from '#lib/ui/primitives/Placeholder.svelte';
	import ItemPictures from './ItemPictures.svelte';

	/**
	 * An item's Overview while its page loads, in the shape it will have (Trevor, 2026-12-25):
	 * its description and pictures when the list it was opened from brought them, else soft bars.
	 */
	interface Props {
		item: WorkshopItem | undefined;
		about: string | undefined;
		/** Its kind shows a preview above About, which needs its file. */
		preview: boolean;
	}
	let { item, about, preview }: Props = $props();
</script>

{#if preview}<Placeholder lines={8} />{/if}
<PageSection title={t('workshop.about')}>
	{#if about}
		<p class="about">{about}</p>
	{:else if item}
		<NoneState icon="info" text={t('none.about')} />
	{:else}
		<div class="lines">
			{#each ['96%', '100%', '91%', '58%'] as width (width)}
				<span><Placeholder {width} /></span>
			{/each}
		</div>
	{/if}
	{#if item}<ItemPictures {item} />{/if}
</PageSection>
<PageSection title={t('workshop.needs')}>
	{#if item?.needs.length === 0}
		<NoneState icon="library" text={t('none.items')} />
	{:else}
		<WaitingRows label={t('workshop.loading')} rows={item?.needs.length ?? 1} />
	{/if}
</PageSection>

<style>
	.about {
		margin: 0;
		white-space: pre-line;
	}
	.lines {
		display: grid;
	}
</style>
