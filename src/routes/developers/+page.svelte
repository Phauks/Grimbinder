<script lang="ts">
	import { APP_NAME } from '#lib/core/brand.ts';
	import ApiPage from '#lib/features/developers/ApiPage.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
</script>

<svelte:head>
	<title>{t('developers.title')} · {APP_NAME}</title>
</svelte:head>

<ApiPage />
