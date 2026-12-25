<script lang="ts">
	import type { Character } from '#lib/core/data/index.ts';
	import type { ConverterFile } from '#lib/core/converters/converter-file.ts';
	import { contentCharacter } from '#lib/core/modes/game-contents.ts';
	import { loadOfficialData, officialData } from '#lib/features/characters/game-data.svelte.ts';
	import { customGames } from '#lib/features/modes/custom-games.svelte.ts';
	import ConvertedPair from './ConvertedPair.svelte';

	/**
	 * Characters and what a converter makes of them, a row each: all its pairs, or the ones a
	 * script uses.
	 */
	interface Props {
		converter: ConverterFile;
		pairs?: readonly { from: string; to: string }[];
	}
	let { converter, pairs }: Props = $props();

	void loadOfficialData();
	const shown = $derived(
		pairs ?? Object.entries(converter.pairs).map(([from, to]) => ({ from, to }))
	);
	const before = $derived(officialData.current?.byId as ReadonlyMap<string, Character> | undefined);
	const after = $derived.by(() => {
		const game = customGames.list.find((g) => g.id === converter.to.id);
		const used = new Set(shown.map((p) => p.to));
		return new Map(
			(game?.characters ?? [])
				.filter((c) => used.has(c.id as string))
				.map((c) => [c.id as string, contentCharacter(c)])
		);
	});
</script>

<ul data-testid="converter-pairs">
	{#each shown as { from, to } (from)}
		<ConvertedPair {from} {to} fromCharacter={before?.get(from)} toCharacter={after.get(to)} />
	{/each}
</ul>

<style>
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
	}
</style>
