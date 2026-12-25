<script lang="ts">
	import type { ConverterWay } from '#lib/core/converters/convert-script.ts';
	import type { GameFile } from '#lib/core/modes/types.ts';
	import { provideRulesets } from '#lib/features/characters/character-context.ts';
	import { loadOfficialData } from '#lib/features/characters/game-data.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import ConvertedPair from './ConvertedPair.svelte';
	import { charactersOf, rulesetOfGame } from './way-games.ts';

	/**
	 * Characters and their partners in the other game, a row each under the two games' names:
	 * all of a converter's pairs, which work both ways, or the ones a script changes.
	 */
	interface Props {
		way: ConverterWay;
		pairs?: readonly { from: string; to: string }[];
		/** Games this device may not have, read from the Workshop for the page. */
		games?: readonly GameFile[];
	}
	let { way, pairs, games = [] }: Props = $props();

	void loadOfficialData();
	provideRulesets((id) => rulesetOfGame(id, games));
	/** The whole list works both ways when its file says which game it started from. */
	const both = $derived(!pairs && way.from.id !== undefined);
	const shown = $derived(pairs ?? Object.entries(way.pairs).map(([from, to]) => ({ from, to })));
	const before = $derived(charactersOf(way.from.id, games));
	const after = $derived(charactersOf(way.to.id, games));
</script>

<div class="games">
	<h4>{way.from.name}</h4>
	<span class="arrow">
		<Icon
			name={both ? 'bothWays' : 'forward'}
			label={t(both ? 'converters.bothWays' : 'converters.becomes')}
		/>
	</span>
	<h4>{way.to.name}</h4>
</div>
<ul data-testid="converter-pairs">
	{#each shown as { from, to } (from)}
		<ConvertedPair
			{from}
			{to}
			fromCharacter={before.get(from)}
			toCharacter={after.get(to)}
			{both}
		/>
	{/each}
</ul>

<style>
	.games {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
		align-items: center;
		gap: var(--space-3);
		padding-block: var(--space-2);
		border-bottom: 1px solid var(--border);
	}
	h4 {
		margin: 0;
		font-size: 1em;
		overflow-wrap: anywhere;
	}
	.arrow {
		color: var(--on-surface-muted);
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
	}
</style>
