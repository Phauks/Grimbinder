<script lang="ts">
	import { APP_NAME } from '#lib/core/brand.ts';
	import ErrorBoundary from '#lib/features/errors/ErrorBoundary.svelte';
	import OneNightPlay from '#lib/features/one-night/OneNightPlay.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
</script>

<svelte:head>
	<title>{t('one-night.oneNight')} · {APP_NAME}</title>
</svelte:head>

<Page title={t('one-night.oneNight')}>
	<ErrorBoundary area="grimoire">
		<OneNightPlay />
	</ErrorBoundary>
</Page>
