<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import RoomsPage from '#lib/features/room-map/RoomsPage.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
</script>

<Page title={t('room.rooms.title')} wide>
	<RoomsPage />
</Page>
