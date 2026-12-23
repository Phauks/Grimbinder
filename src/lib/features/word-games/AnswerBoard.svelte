<script lang="ts">
	import type { Answer, AnswersLeft } from '#lib/core/word-games/ask.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';

	/**
	 * The answers of a game that counts them, each with how many are left; Yes and No share one
	 * pile, shown above them (AskTable). Then that the word is found, where it doesn't count who
	 * found it.
	 */
	interface Props {
		left?: AnswersLeft;
		onanswer: (answer: Answer) => void;
		oncorrect?: () => void;
		testid: string;
	}

	let { left, onanswer, oncorrect, testid }: Props = $props();
	const ANSWERS: Answer[] = ['yes', 'no', 'maybe', 'soClose'];
</script>

{#if left || oncorrect}
	<div class="board" data-testid="{testid}-board">
		{#if left}
			{#each ANSWERS as answer (answer)}
				{@const some = answer === 'yes' || answer === 'no' ? undefined : left[answer]}
				<Button disabled={(some ?? left.yesNo) <= 0} onclick={() => onanswer(answer)}
					>{t(`word-games.answer.${answer}`)}
					{#if some !== undefined}<CountBadge count={some} />{/if}</Button
				>
			{/each}
		{/if}
		<!-- One of the answers, not a bar over them: on a short phone they scroll together. -->
		{#if oncorrect}
			<div class="correct">
				<Button variant="accent" onclick={oncorrect}>{t('word-games.answer.correct')}</Button>
			</div>
		{/if}
	</div>
{/if}

<style>
	.board {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(8.5rem, 1fr));
		gap: var(--space-2);
	}
	.correct {
		display: grid;
		grid-column: 1 / -1;
	}
</style>
