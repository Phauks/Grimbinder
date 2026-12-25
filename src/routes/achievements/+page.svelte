<script lang="ts">
	import AchievementsPage from '#lib/features/achievements/AchievementsPage.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
</script>

<svelte:head>
	<title>{t('achievements.title')}</title>
</svelte:head>

<AchievementsPage />
