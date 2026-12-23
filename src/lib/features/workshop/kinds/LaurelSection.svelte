<script lang="ts">
	import LaurelPreview from '#lib/features/laurels/LaurelPreview.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import type { KindSectionProps } from './kind-view.ts';
	import type { LaurelView } from './laurel-view.svelte.ts';

	/** A laurel's wreath on its page, round the player's own avatar, its colour and motion to try. */
	let { view }: KindSectionProps = $props();
	const lv = $derived(view as LaurelView);
</script>

<PageSection title={t('workshop.preview')}>
	{#if lv.laurel}
		<LaurelPreview laurel={lv.laurel} bind:picked={lv.picked} />
	{:else}
		<NoneState icon="laurel" text={t('none.preview')} />
	{/if}
</PageSection>
