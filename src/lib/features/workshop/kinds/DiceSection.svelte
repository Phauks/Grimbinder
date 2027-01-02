<script lang="ts">
	import DicePreview from '#lib/features/dice-sets/DicePreview.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import type { DiceView } from './dice-view.svelte.ts';
	import type { KindSectionProps } from './kind-view.ts';

	/** Six dice of a set, on its page. */
	let { view }: KindSectionProps = $props();
	const dice = $derived(view as DiceView);
</script>

<PageSection title={t('workshop.preview')}>
	{#if dice.set}
		<DicePreview design={dice.set} />
	{:else}
		<NoneState icon="roll" text={t('none.preview')} />
	{/if}
</PageSection>
