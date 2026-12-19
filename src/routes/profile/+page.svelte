<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ProfileScreen from '#lib/features/player/ProfileScreen.svelte';
</script>

<svelte:head>
	<title>{t('player.profilePageTitle')}</title>
</svelte:head>

<ProfileScreen />
