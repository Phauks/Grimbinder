<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ChartsPage from '#lib/features/workshop/ChartsPage.svelte';
</script>

<svelte:head>
	<title>{t('workshop.charts.title')}</title>
</svelte:head>

<ChartsPage />
