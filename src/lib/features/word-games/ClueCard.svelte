<script lang="ts">
	import type { ClueCard } from '#lib/core/word-games/clues.ts';
	import { called, roleOf, type WordRules } from '#lib/core/word-games/rules.ts';
	import WordCard from './WordCard.svelte';

	/** What a secret word game's card says: its word, or the role of a player who holds none. */
	interface Props {
		rules: WordRules;
		card: ClueCard;
		category?: string;
	}

	let { rules, card, category }: Props = $props();
</script>

<WordCard odd={card.role && called(roleOf(rules, card.role))} word={card.word} {category} />
