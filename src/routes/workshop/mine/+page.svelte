<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import MyItemsPage from '#lib/features/workshop/MyItemsPage.svelte';
</script>

<svelte:head>
	<title>{t('workshop.mine.title')}</title>
</svelte:head>

<MyItemsPage />
