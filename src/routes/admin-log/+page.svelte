<script lang="ts">
	import { APP_NAME } from '#lib/core/brand.ts';
	import AdminLogPage from '#lib/features/admin/AdminLogPage.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
</script>

<svelte:head>
	<title>{`${t('admin-log.title')} · ${APP_NAME}`}</title>
</svelte:head>

<AdminLogPage />
