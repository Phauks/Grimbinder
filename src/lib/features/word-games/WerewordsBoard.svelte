<script lang="ts">
	import type { Answer, AnswersLeft } from '#lib/core/word-games/werewords.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';

	/**
	 * The Mayor's answers, each with how many are left; Yes and No share one pile, shown above
	 * them (YesNoLeft).
	 */
	interface Props {
		left: AnswersLeft;
		onanswer: (answer: Answer) => void;
		oncorrect: () => void;
	}

	let { left, onanswer, oncorrect }: Props = $props();
	const ANSWERS: Answer[] = ['yes', 'no', 'maybe', 'soClose'];
	const count = (answer: Answer) =>
		answer === 'yes' || answer === 'no' ? undefined : left[answer];
</script>

<div class="board" data-testid="werewords-board">
	{#each ANSWERS as answer (answer)}
		{@const some = count(answer)}
		<Button disabled={(some ?? left.yesNo) <= 0} onclick={() => onanswer(answer)}
			>{t(`word-games.answer.${answer}`)}
			{#if some !== undefined}<CountBadge count={some} />{/if}</Button
		>
	{/each}
	<!-- One of the answers, not a bar over them: on a short phone they scroll together. -->
	<div class="correct">
		<Button variant="accent" onclick={oncorrect}>{t('word-games.answer.correct')}</Button>
	</div>
</div>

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
