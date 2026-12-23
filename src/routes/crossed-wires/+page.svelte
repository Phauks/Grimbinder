<script lang="ts">
	import { APP_NAME } from '#lib/core/brand.ts';
	import ErrorBoundary from '#lib/features/errors/ErrorBoundary.svelte';
	import ClueGamePage from '#lib/features/word-games/ClueGamePage.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
</script>

<svelte:head>
	<title>{t('word-games.crossed-wires')} · {APP_NAME}</title>
</svelte:head>

<ErrorBoundary area="grimoire">
	<ClueGamePage game="crossed-wires" />
</ErrorBoundary>
