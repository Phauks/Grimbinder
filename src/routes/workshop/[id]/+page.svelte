<script lang="ts">
	import { APP_NAME } from '#lib/core/app-name.ts';
	import WorkshopItemPage from '#lib/features/workshop/WorkshopItemPage.svelte';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();
</script>

<svelte:head>
	<title>{APP_NAME}</title>
</svelte:head>

<!-- One Workshop item's own page, signed in or not (Trevor, 2026-12-17). -->
{#key params.id}
	<WorkshopItemPage id={params.id} />
{/key}
