<script lang="ts">
	import { page } from '$app/state';
	import GameDesignerPage from '#lib/features/game-designer/GameDesignerPage.svelte';
	import { making } from '#lib/features/table-maker/making.svelte.ts';
	import TableMakerPage from '#lib/features/table-maker/TableMakerPage.svelte';

	// An address says which it opens: a Library table's Edit, a game's, or a draft edited together.
	$effect.pre(() => {
		const { hash } = page.url;
		if (hash) making.table = hash.startsWith('#table');
	});
</script>

{#if making.table}<TableMakerPage />{:else}<GameDesignerPage />{/if}
