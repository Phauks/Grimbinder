<script lang="ts">
	import { APP_NAME } from '#lib/core/brand.ts';
	import BackgroundBuilderPage from '#lib/features/background-builder/BackgroundBuilderPage.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
</script>

<svelte:head>
	<title>{t('background-builder.title')} · {APP_NAME}</title>
</svelte:head>

<BackgroundBuilderPage />
