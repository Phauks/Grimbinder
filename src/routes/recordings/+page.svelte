<script lang="ts">
	import { APP_NAME } from '#lib/core/brand.ts';
	import RecordingsPage from '#lib/features/voice/recording/RecordingsPage.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
</script>

<svelte:head>
	<title>{`${t('voice.recordings.title')} · ${APP_NAME}`}</title>
</svelte:head>

<RecordingsPage />
