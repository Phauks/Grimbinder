<script lang="ts">
	import { APP_NAME } from '#lib/core/brand.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import RoomsPage from '#lib/features/room-map/RoomsPage.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
</script>

<svelte:head>
	<title>{t('room.rooms.title')} · {APP_NAME}</title>
</svelte:head>

<Page title={t('room.rooms.title')} wide fill>
	<RoomsPage />
</Page>
