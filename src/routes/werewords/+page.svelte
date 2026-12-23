<script lang="ts">
	import { APP_NAME } from '#lib/core/brand.ts';
	import ErrorBoundary from '#lib/features/errors/ErrorBoundary.svelte';
	import AskGamePage from '#lib/features/word-games/AskGamePage.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
</script>

<svelte:head>
	<title>{t('word-games.werewords')} · {APP_NAME}</title>
</svelte:head>

<ErrorBoundary area="grimoire">
	<AskGamePage game="werewords" />
</ErrorBoundary>
