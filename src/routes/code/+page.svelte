<script lang="ts">
	import { APP_NAME } from '#lib/core/brand.ts';
	import UseCodePage from '#lib/features/codes/UseCodePage.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
</script>

<svelte:head>
	<title>{`${t('codes.use')} · ${APP_NAME}`}</title>
</svelte:head>

<UseCodePage />
