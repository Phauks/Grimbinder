<script lang="ts">
	import { APP_NAME } from '#lib/core/brand.ts';
	import ErrorBoundary from '#lib/features/errors/ErrorBoundary.svelte';
	import OneNightPage from '#lib/features/one-night/OneNightPage.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
</script>

<svelte:head>
	<title>{t('one-night.oneNight')} · {APP_NAME}</title>
</svelte:head>

<ErrorBoundary area="grimoire">
	<OneNightPage />
</ErrorBoundary>
