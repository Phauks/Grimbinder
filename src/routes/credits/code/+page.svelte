<script lang="ts">
	import { APP_NAME } from '#lib/core/brand.ts';
	import CodeCreditsPage from '#lib/features/about/CodeCreditsPage.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
</script>

<svelte:head>
	<title>{t('shell.creditsCode')} · {APP_NAME}</title>
</svelte:head>

<CodeCreditsPage />
