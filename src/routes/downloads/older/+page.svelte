<script lang="ts">
	import { APP_NAME } from '#lib/core/brand.ts';
	import OlderPage from '#lib/features/downloads/OlderPage.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
</script>

<svelte:head>
	<title>{t('downloads.older')} · {APP_NAME}</title>
</svelte:head>

<OlderPage />
