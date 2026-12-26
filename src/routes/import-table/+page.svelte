<script lang="ts">
	import { APP_NAME } from '#lib/core/brand.ts';
	import ImportTablePage from '#lib/features/tabletop-simulator/ImportTablePage.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
</script>

<svelte:head>
	<title>{t('table-import.title')} · {APP_NAME}</title>
</svelte:head>

<ImportTablePage />
