<script lang="ts">
	import { APP_NAME } from '#lib/core/brand.ts';
	import SupportPage from '#lib/features/support/SupportPage.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
</script>

<svelte:head>
	<title>{`${t('support.title')} · ${APP_NAME}`}</title>
</svelte:head>

<SupportPage />
