<script lang="ts">
	import SeatPreview from '#lib/features/laurels/SeatPreview.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import type { KindSectionProps } from './kind-view.ts';
	import type { MotionView } from './motion-view.svelte.ts';

	/** A laurel motion on its page, on the player's own laurel round their own avatar. */
	let { view }: KindSectionProps = $props();
	const mv = $derived(view as MotionView);
</script>

<PageSection title={t('workshop.preview')}>
	{#if mv.frame}
		<SeatPreview frame={mv.frame} />
	{:else}
		<NoneState icon="motion" text={t('none.preview')} />
	{/if}
</PageSection>
