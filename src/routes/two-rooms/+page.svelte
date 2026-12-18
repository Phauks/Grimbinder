<script lang="ts">
	import { APP_NAME } from '#lib/core/brand.ts';
	import ErrorBoundary from '#lib/features/errors/ErrorBoundary.svelte';
	import TwoRoomsPage from '#lib/features/two-rooms/TwoRoomsPage.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
</script>

<svelte:head>
	<title>{t('two-rooms.name')} · {APP_NAME}</title>
</svelte:head>

<Page title={t('two-rooms.name')}>
	<ErrorBoundary area="grimoire">
		<TwoRoomsPage />
	</ErrorBoundary>
</Page>
