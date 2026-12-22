<script lang="ts">
	import { WORKSHOP_KINDS } from '#lib/core/workshop/workshop.ts';
	import GameCategoryPage from '#lib/features/workshop/GameCategoryPage.svelte';
	import KindCategoryPage from '#lib/features/workshop/KindCategoryPage.svelte';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();
	const kind = $derived(WORKSHOP_KINDS.find((k) => k === params.kind));
</script>

<!-- A kind the app doesn't know (an old or mistyped link) shows the game's kinds. -->
{#if kind}
	<KindCategoryPage game={params.game} {kind} />
{:else}
	<GameCategoryPage game={params.game} />
{/if}
