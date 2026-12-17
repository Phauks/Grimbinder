<script lang="ts">
	import { APP_NAME } from '#lib/core/app-name.ts';
	import ErrorBoundary from '#lib/features/errors/ErrorBoundary.svelte';
	import WerewordsPlay from '#lib/features/word-games/WerewordsPlay.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
</script>

<svelte:head>
	<title>{t('word-games.werewords')} · {APP_NAME}</title>
</svelte:head>

<Page title={t('word-games.werewords')}>
	<ErrorBoundary area="grimoire">
		<WerewordsPlay />
	</ErrorBoundary>
</Page>
