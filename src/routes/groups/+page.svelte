<script lang="ts">
	import GroupsPage from '#lib/features/groups/GroupsPage.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
</script>

<svelte:head>
	<title>{t('groups.title')}</title>
</svelte:head>

<GroupsPage />
