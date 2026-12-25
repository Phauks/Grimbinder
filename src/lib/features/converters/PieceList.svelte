<script lang="ts">
	import type { ConverterWay } from '#lib/core/converters/convert-script.ts';
	import type { Json } from '#lib/core/data/validate.ts';
	import { contentCharacter } from '#lib/core/modes/game-contents.ts';
	import { provideRulesets } from '#lib/features/characters/character-context.ts';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import { charactersOf, rulesetOfGame } from './way-games.ts';

	/**
	 * A script's characters with no partner, each opening its details: its game's own, or one the
	 * script itself describes. One this device doesn't know is its name alone.
	 */
	interface Props {
		way: ConverterWay;
		/** Script entries, or an id and a name. */
		characters: readonly Json[];
	}
	let { way, characters }: Props = $props();

	provideRulesets((id) => rulesetOfGame(id));
	const known = $derived(charactersOf(way.from.id));
	const shown = $derived(
		characters.map((entry) => ({
			name: String(entry.name ?? entry.id),
			character:
				known.get(String(entry.id)) ??
				(typeof entry.ability === 'string' ? contentCharacter(entry) : undefined)
		}))
	);
</script>

<ul>
	{#each shown as { name, character }, i (i)}
		<li>
			{#if character}<CharacterPiece template="badge" {character} />{:else}{name}{/if}
		</li>
	{/each}
</ul>

<style>
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-wrap: wrap;
		column-gap: var(--space-3);
	}
	li {
		display: flex;
		align-items: center;
		min-height: var(--tap-target);
	}
</style>
