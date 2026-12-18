<script lang="ts">
	import type { Alignment, Character } from '#lib/core/data/index.ts';
	import CharacterToken from '#lib/features/characters/CharacterToken.svelte';
	import GenericGuessToken from './GenericGuessToken.svelte';
	import SplitGuessFace from './SplitGuessFace.svelte';
	import type { GenericGuess, SeatGuess } from './grim-guesses.ts';

	/**
	 * A seat's token on the player's grim: its marked Traveller, or every guess at once, split
	 * when there are two or three (Trevor, 2026-11-13). A character's name is always on it, as
	 * on the board (Trevor, 2026-12-17).
	 */
	interface Props {
		/** The seat's marked Traveller, whose character the town knows. */
		known?: Character;
		/** The seat's guesses, newest first. */
		all: readonly SeatGuess[];
		/** The Traveller's alignment, if the player marked one. */
		team?: Alignment;
		/** The token's size in px, as the seat draws it. */
		size: number;
		/** The word for a type or alignment guess. */
		label: (guess: GenericGuess) => string;
	}

	let { known, all, team, size, label }: Props = $props();
	const shown = $derived(known ?? all[0]?.generic ?? all[0]?.character);
</script>

{#if !known && all.length > 1}<SplitGuessFace
		entries={all}
		{size}
	/>{:else if shown && 'key' in shown}<GenericGuessToken
		guess={shown}
		label={label(shown)}
		{size}
	/>{:else if shown}<CharacterToken
		character={shown}
		alignment={shown === known ? team : undefined}
		{size}
		showName
	/>{/if}
