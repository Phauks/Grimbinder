<script lang="ts">
	import ObsSteps from '#lib/features/voice/streaming/ObsSteps.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
</script>

<!-- The steps for before a game, from the FAQ; Your stream shows them with the link to copy. -->
<Page title={t('obs.title')}>
	<PageSection title={t('showcase.stream')} card>
		<p>{t('obs.before')}</p>
		<ObsSteps />
	</PageSection>
</Page>
