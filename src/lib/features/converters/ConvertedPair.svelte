<script lang="ts">
	import type { Character } from '#lib/core/data/index.ts';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';

	/** A character and the one it becomes, each by name alone when this device doesn't have it. */
	interface Props {
		from: string;
		to: string;
		fromCharacter?: Character;
		toCharacter?: Character;
		/** The pair works both ways, as a converter's own list says. */
		both?: boolean;
	}
	let { from, to, fromCharacter, toCharacter, both = false }: Props = $props();
</script>

<li>
	<span class="side">{@render one(from, fromCharacter)}</span>
	<span class="arrow"
		><Icon
			name={both ? 'bothWays' : 'forward'}
			label={t(both ? 'converters.bothWays' : 'converters.becomes')}
		/></span
	>
	<span class="side">{@render one(to, toCharacter)}</span>
</li>

{#snippet one(id: string, character: Character | undefined)}
	{#if character}
		<CharacterPiece template="badge" {character} />
	{:else}
		{id}
	{/if}
{/snippet}

<style>
	li {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
		align-items: center;
		gap: var(--space-3);
		min-height: var(--tap-target);
	}
	.side {
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.arrow {
		color: var(--on-surface-muted);
	}
</style>
