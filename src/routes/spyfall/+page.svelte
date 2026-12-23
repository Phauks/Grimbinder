<script lang="ts">
	import { APP_NAME } from '#lib/core/brand.ts';
	import ErrorBoundary from '#lib/features/errors/ErrorBoundary.svelte';
	import PlaceGamePage from '#lib/features/word-games/PlaceGamePage.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
</script>

<svelte:head>
	<title>{t('word-games.spyfall')} · {APP_NAME}</title>
</svelte:head>

<ErrorBoundary area="grimoire">
	<PlaceGamePage game="spyfall" />
</ErrorBoundary>
