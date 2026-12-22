<script lang="ts">
	import { APP_NAME } from '#lib/core/brand.ts';
	import ServerPage from '#lib/features/admin/ServerPage.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
</script>

<svelte:head>
	<title>{`${t('server.title')} · ${APP_NAME}`}</title>
</svelte:head>

<ServerPage />
