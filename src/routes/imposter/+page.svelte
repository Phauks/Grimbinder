<script lang="ts">
	import { APP_NAME } from '#lib/core/brand.ts';
	import ErrorBoundary from '#lib/features/errors/ErrorBoundary.svelte';
	import ImposterPlay from '#lib/features/word-games/ImposterPlay.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
</script>

<svelte:head>
	<title>{t('word-games.imposter')} · {APP_NAME}</title>
</svelte:head>

<ErrorBoundary area="grimoire">
	<ImposterPlay />
</ErrorBoundary>
