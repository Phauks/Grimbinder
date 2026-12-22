<script lang="ts">
	import { APP_NAME } from '#lib/core/brand.ts';
	import ErrorBoundary from '#lib/features/errors/ErrorBoundary.svelte';
	import NightPage from '#lib/features/one-night/NightPage.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
</script>

<svelte:head>
	<title>{t('one-night.cheeseThief')} · {APP_NAME}</title>
</svelte:head>

<ErrorBoundary area="grimoire">
	<NightPage game="cheese-thief" />
</ErrorBoundary>
