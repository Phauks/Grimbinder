<script lang="ts">
	import ObsSteps from '#lib/features/voice/streaming/ObsSteps.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
</script>

<!-- The steps for before a game; Your stream shows them with the link to copy. -->
<PageSection title={t('obs.title')}>
	<p>{t('obs.before')}</p>
	<ObsSteps />
</PageSection>

<style>
	p {
		margin: 0;
	}
</style>
