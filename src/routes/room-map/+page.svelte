<script lang="ts">
	import { APP_NAME } from '#lib/core/brand.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import RoomMapEditor from '#lib/features/room-map/RoomMapEditor.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
</script>

<svelte:head>
	<title>{t('room.map.title')} · {APP_NAME}</title>
</svelte:head>

<Page title={t('room.map.title')} wide fill>
	<RoomMapEditor />
</Page>
