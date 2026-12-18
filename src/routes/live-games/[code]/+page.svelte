<script lang="ts">
	import { APP_NAME } from '#lib/core/brand.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import TownPage from '#lib/features/room/TownPage.svelte';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();
</script>

<svelte:head>
	<title>{`${t('room.liveGames.title')} · ${APP_NAME}`}</title>
</svelte:head>

<!-- An admin watching one room, read-only and unseen (plan J31). -->
{#key params.code}
	<TownPage code={params.code} admin />
{/key}
