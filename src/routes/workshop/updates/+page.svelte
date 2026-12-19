<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import UpdatesPage from '#lib/features/workshop/UpdatesPage.svelte';
</script>

<svelte:head>
	<title>{t('workshop.updates.title')}</title>
</svelte:head>

<UpdatesPage />
