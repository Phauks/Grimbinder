<script lang="ts">
	import DiscordPage from '#lib/features/discord/DiscordPage.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
</script>

<svelte:head>
	<title>{t('discord.title')}</title>
</svelte:head>

<DiscordPage />
