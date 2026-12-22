<script lang="ts">
	import { APP_NAME } from '#lib/core/brand.ts';
	import ErrorBoundary from '#lib/features/errors/ErrorBoundary.svelte';
	import FakeArtistPage from '#lib/features/word-games/FakeArtistPage.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
</script>

<svelte:head>
	<title>{t('word-games.fake-artist')} · {APP_NAME}</title>
</svelte:head>

<Page title={t('word-games.fake-artist')}>
	<ErrorBoundary area="grimoire">
		<FakeArtistPage />
	</ErrorBoundary>
</Page>
