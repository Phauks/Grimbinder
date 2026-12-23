<script lang="ts">
	import type { AskParts } from '#lib/core/data/ruleset/read-ask.ts';
	import { askRole } from '#lib/core/word-games/ask-rules.ts';
	import type { AskCard } from '#lib/core/word-games/ask.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';

	/**
	 * What a card says in a secret word game of questions: the player's role, and beside it that
	 * they answer the questions, which everyone knows; the word, where they have it; and who is on
	 * their side, where those know each other.
	 */
	interface Props {
		rules: AskParts;
		card: AskCard;
		players: readonly string[];
	}

	let { rules, card, players }: Props = $props();
	const role = $derived(card.role && askRole(rules, card.role).one);
</script>

<span class="kind">{t('word-games.youAre')}</span>
{#if card.answers}
	<strong>{rules.questions.answerer.one}</strong>
	{#if role}<span class="kind">{t('word-games.secretRole')}</span>{/if}
{/if}
{#if role}<strong>{role}</strong>{/if}
{#if card.word}<span class="kind">{t('word-games.theWord')}</span><strong>{card.word}</strong>{/if}
{#if card.with}
	<span class="kind">{t('word-games.onYourSide')}</span>
	<strong>{card.with.map((seat) => players[seat] ?? '').join(t('word-games.and'))}</strong>
{/if}
