<script lang="ts">
	import WorkshopItemPage from '#lib/features/workshop/WorkshopItemPage.svelte';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();
</script>

<!-- One Workshop item's own page, signed in or not (Trevor, 2026-12-17). -->
{#key params.id}
	<WorkshopItemPage id={params.id} />
{/key}
