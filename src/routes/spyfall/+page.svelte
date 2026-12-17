<script lang="ts">
	import { APP_NAME } from '#lib/core/app-name.ts';
	import ErrorBoundary from '#lib/features/errors/ErrorBoundary.svelte';
	import SpyfallPlay from '#lib/features/word-games/SpyfallPlay.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
</script>

<svelte:head>
	<title>{t('word-games.spyfall')} · {APP_NAME}</title>
</svelte:head>

<Page title={t('word-games.spyfall')}>
	<ErrorBoundary area="grimoire">
		<SpyfallPlay />
	</ErrorBoundary>
</Page>
