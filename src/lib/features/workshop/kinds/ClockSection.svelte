<script lang="ts">
	import ClockPreview from '#lib/features/nomination-clock/ClockPreview.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import type { ClockView } from './clock-view.svelte.ts';
	import type { KindSectionProps } from './kind-view.ts';

	/** A nomination clock at work, on its page. */
	let { view }: KindSectionProps = $props();
	const cv = $derived(view as ClockView);
</script>

<PageSection title={t('workshop.preview')}>
	{#if cv.clock}
		<ClockPreview clock={cv.clock} />
	{:else}
		<NoneState icon="timer" text={t('none.preview')} />
	{/if}
</PageSection>
