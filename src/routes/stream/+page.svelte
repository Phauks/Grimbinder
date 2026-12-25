<script lang="ts">
	import { APP_NAME } from '#lib/core/brand.ts';
	import StreamPage from '#lib/features/stream/StreamPage.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
</script>

<svelte:head>
	<title>{`${t('stream.mark')} · ${APP_NAME}`}</title>
</svelte:head>

<StreamPage />
