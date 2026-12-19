<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ApiKeysPage from '#lib/features/account/ApiKeysPage.svelte';
</script>

<svelte:head>
	<title>{t('apiKeys.pageTitle')}</title>
</svelte:head>

<ApiKeysPage />
