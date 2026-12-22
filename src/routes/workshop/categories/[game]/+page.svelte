<script lang="ts">
	import GameCategoryPage from '#lib/features/workshop/GameCategoryPage.svelte';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();
</script>

<GameCategoryPage game={params.game} />
