<script lang="ts">
	import { APP_NAME } from '#lib/core/brand.ts';
	import ErrorBoundary from '#lib/features/errors/ErrorBoundary.svelte';
	import QuickGamePage from '#lib/features/word-games/QuickGamePage.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
</script>

<svelte:head>
	<title>{t('word-games.heads-up')} · {APP_NAME}</title>
</svelte:head>

<ErrorBoundary area="grimoire">
	<QuickGamePage game="heads-up" />
</ErrorBoundary>
