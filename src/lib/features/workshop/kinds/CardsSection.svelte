<script lang="ts">
	import { readInfoTokenSet, type SetCard } from '#lib/core/data/info-token-sets.ts';
	import SetCards from '#lib/features/info-tokens/SetCards.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { fetchItemFile } from '../workshop-api.ts';
	import type { KindSectionProps } from './kind-view.ts';

	/** An info token set's cards on its Workshop page, read from its newest file uncounted. */
	let { id, item }: KindSectionProps = $props();
	const count = $derived(item.count);

	let cards = $state.raw<SetCard[] | undefined>();
	$effect(() => {
		const itemId = id;
		cards = undefined;
		void (async () => {
			try {
				const read = readInfoTokenSet((await fetchItemFile(itemId)).file);
				if (read.ok && itemId === id) cards = read.set.cards;
			} catch {
				// The cards stay "None"; Download says what went wrong.
			}
		})();
	});
</script>

<PageSection title={t('workshop.fact.cards')} {count}>
	{#if cards}
		<SetCards {cards} />
	{:else}
		<NoneState icon="info" text={t('none.infoTokens')} />
	{/if}
</PageSection>
