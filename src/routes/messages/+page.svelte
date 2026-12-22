<script lang="ts">
	import MessagesPage from '#lib/features/messages/MessagesPage.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
</script>

<svelte:head>
	<title>{t('messages.title')}</title>
</svelte:head>

<MessagesPage />
