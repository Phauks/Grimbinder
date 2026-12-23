<script lang="ts">
	import { APP_NAME } from '#lib/core/brand.ts';
	import ErrorBoundary from '#lib/features/errors/ErrorBoundary.svelte';
	import BluffGamePage from '#lib/features/word-games/BluffGamePage.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
</script>

<svelte:head>
	<title>{t('word-games.sounds-fishy')} · {APP_NAME}</title>
</svelte:head>

<ErrorBoundary area="grimoire">
	<BluffGamePage game="sounds-fishy" />
</ErrorBoundary>
