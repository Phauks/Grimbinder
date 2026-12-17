<script lang="ts">
	import { APP_NAME } from '#lib/core/app-name.ts';
	import PublicGamesPage from '#lib/features/public-games/PublicGamesPage.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
</script>

<svelte:head>
	<title>{`${t('public-games.title')} · ${APP_NAME}`}</title>
</svelte:head>

<PublicGamesPage />
