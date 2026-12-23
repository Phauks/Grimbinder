<script lang="ts">
	import ThemePreview from '#lib/features/themes/ThemePreview.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import type { KindSectionProps } from './kind-view.ts';
	import type { ThemeView } from './theme-view.svelte.ts';

	/** A sample of the app in a theme's colours, on its page. */
	let { view }: KindSectionProps = $props();
	const tv = $derived(view as ThemeView);
</script>

<PageSection title={t('workshop.preview')}>
	{#if tv.theme}
		<ThemePreview file={tv.theme} />
	{:else}
		<NoneState icon="appearance" text={t('none.preview')} />
	{/if}
</PageSection>
