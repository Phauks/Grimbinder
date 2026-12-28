<script lang="ts">
	import { APP_NAME } from '#lib/core/brand.ts';
	import TeamPage from '#lib/features/admin/TeamPage.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
</script>

<svelte:head>
	<title>{`${t('team.title')} · ${APP_NAME}`}</title>
</svelte:head>

<TeamPage />
