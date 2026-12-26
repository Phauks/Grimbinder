<script lang="ts">
	import { APP_NAME } from '#lib/core/brand.ts';
	import ErrorBoundary from '#lib/features/errors/ErrorBoundary.svelte';
	import OpenTablePage from '#lib/features/open-table/OpenTablePage.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
</script>

<svelte:head>
	<title>{`${t('open-table.title')} · ${APP_NAME}`}</title>
</svelte:head>

<ErrorBoundary area="grimoire">
	<OpenTablePage />
</ErrorBoundary>
