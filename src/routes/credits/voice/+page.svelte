<script lang="ts">
	import { APP_NAME } from '#lib/core/brand.ts';
	import VoiceCreditsPage from '#lib/features/about/VoiceCreditsPage.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
</script>

<svelte:head>
	<title>{t('shell.creditsVoice')} · {APP_NAME}</title>
</svelte:head>

<VoiceCreditsPage />
