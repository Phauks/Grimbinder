<script lang="ts">
	import { APP_NAME } from '#lib/core/brand.ts';
	import ArtCreditsPage from '#lib/features/about/ArtCreditsPage.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
</script>

<svelte:head>
	<title>{t('shell.creditsArt')} · {APP_NAME}</title>
</svelte:head>

<ArtCreditsPage />
