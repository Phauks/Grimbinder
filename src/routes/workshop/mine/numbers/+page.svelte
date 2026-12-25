<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import NumbersPage from '#lib/features/workshop/NumbersPage.svelte';
</script>

<svelte:head>
	<title>{t('workshop.numbers.title')}</title>
</svelte:head>

<NumbersPage />
