<script lang="ts">
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import type { AnswerValue } from '#lib/core/rules/night/info/reliability.ts';
	import type { CharacterLookup } from '#lib/core/model/index.ts';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import { typeLabel } from '#lib/features/reference/game-words.svelte.ts';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';

	/**
	 * A night answer's set of characters (the Godfather's Outsiders in play) as badges, then
	 * any more of the type the Storyteller picks ("+1 Outsider" for a Spy); "None" when empty.
	 */
	interface Props {
		value: Extract<AnswerValue, { kind: 'characters' }>;
		characters: CharacterLookup;
		interactive?: boolean;
	}

	let { value, characters, interactive = true }: Props = $props();
</script>

{#each value.value as id, n (id)}{n ? ', ' : ''}<CharacterPiece
		template="badge"
		characterId={id}
		character={characters.get(id)}
		{interactive}
	/>{/each}{#if value.more}{value.value.length > 0 ? ', ' : ''}+<CountBadge
		count={value.more.count}
	/>
	{typeLabel(value.more.type)}{:else if value.value.length === 0}<NoneState inline />{/if}
