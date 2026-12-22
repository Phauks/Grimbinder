<script lang="ts">
	import { APP_NAME } from '#lib/core/brand.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import RoomPage from '#lib/features/room-map/RoomPage.svelte';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();
</script>

<svelte:head>
	<title>{t('room.rooms.title')} · {APP_NAME}</title>
</svelte:head>

<!-- One room built on this device (Trevor, 2026-12-19: several rooms). -->
{#key params.id}
	<RoomPage id={params.id} />
{/key}
