<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import CategoriesPage from '#lib/features/workshop/CategoriesPage.svelte';
</script>

<svelte:head>
	<title>{t('workshop.categories.title')}</title>
</svelte:head>

<CategoriesPage />
