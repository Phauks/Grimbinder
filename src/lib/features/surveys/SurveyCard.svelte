<script lang="ts">
	import { tick, untrack } from 'svelte';
	import {
		answeredAll,
		askedOf,
		MAX_WORDS,
		nextQuestion,
		type Answer,
		type Answers,
		type Question
	} from '#lib/core/surveys/questions.ts';
	import type { LiveSurvey } from '#lib/core/surveys/survey.ts';
	import type { MarkAsked } from '#lib/core/profile/plan-mark.ts';
	import { resultWords, rewardLines } from '#lib/features/codes/reward-words.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Chip from '#lib/ui/primitives/Chip.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { giftWords, offerWords } from './survey-words.ts';
	import SurveyStars from './SurveyStars.svelte';
	import type { GiftState } from './surveys.svelte.ts';

	/**
	 * A survey as people see it (plan M222; Trevor, 2026-12-31: "small and easy to dismiss"): one
	 * question at a time, closed with one press at any of them. The first answer is a whole one as
	 * it is pressed, and the other questions are offered beside it ("allow only doing star, or also
	 * reviewing the additional questions"). An admin putting a survey together sees the same card.
	 */
	interface Props {
		survey: LiveSurvey;
		/** What they answered before they closed it. */
		start?: Answers;
		/** It was finished before, and only its gift is still to come. */
		finished?: boolean;
		gift?: GiftState;
		/** They can say that we may write back. */
		signedIn?: boolean;
		/** The mark by their name now. */
		shownMark?: MarkAsked;
		/** After each question, with every answer so far. */
		onAnswer?: (answers: Answers, done: boolean, back: boolean) => void;
		/** It says thank you, or gives its gift: nothing is left to answer. */
		onEnd?: () => void;
		/** They want the other questions too. */
		onMore?: () => void;
		onClose?: () => void;
		onSignIn?: () => void;
		/** Asks for the gift again. */
		onRetry?: () => void;
		onShowMark?: (word: string) => void;
	}
	let {
		survey,
		start = {},
		finished = false,
		gift = { state: 'none' },
		signedIn = false,
		shownMark,
		onAnswer,
		onEnd,
		onMore,
		onClose,
		onSignIn,
		onRetry,
		onShowMark
	}: Props = $props();

	const { questions } = $derived(survey);
	const first = $derived(questions[0]);
	let answers = $state.raw<Answers>(untrack(() => start));
	let atId = $state(untrack(() => begin()?.id));
	/** The question on the card; undefined once there are no more. */
	const at = $derived(questions.find(({ id }) => id === atId));
	let picked = $state.raw<readonly number[]>([]);
	let words = $state('');
	let back = $state(false);
	let heading = $state<HTMLElement>();

	/** Where they left off: the first question without an answer. */
	function begin(): Question | undefined {
		return finished ? undefined : askedOf(questions, start).find(({ id }) => !(id in start));
	}

	const asked = $derived(askedOf(questions, answers));
	const place = $derived(asked.findIndex(({ id }) => id === at?.id) + 1);
	const left = $derived(asked.length - place);
	/** The first question is answered, and the card waits to see whether they want the others. */
	const offered = $derived(at === first && answers[first.id] !== undefined);
	const got = $derived(gift.state === 'got' ? gift.gift : undefined);

	/** The next question takes over what had the focus, so a keyboard or reader stays on the card. */
	async function go(next: Question | undefined): Promise<void> {
		const held = heading?.closest('section')?.contains(document.activeElement);
		atId = next?.id;
		picked = [];
		words = '';
		if (!next) onEnd?.();
		await tick();
		if (held) heading?.focus();
	}

	function answer(value: Answer | undefined): void {
		if (!at) return;
		const question = at;
		const { [question.id]: _before, ...others } = answers;
		void _before;
		answers = value === undefined ? others : { ...others, [question.id]: value };
		const next = nextQuestion(questions, answers, question.id);
		onAnswer?.(answers, !next && answeredAll(questions, answers), back);
		// The others are only offered; one that is the whole survey goes straight to the end.
		if (question === first && next) return;
		void go(next);
	}
	/** On to the others, with the first as it reads now: a list or words may have changed since. */
	function goOn(): void {
		if (typed !== undefined && ready) {
			answers = { ...answers, [first.id]: typed };
			onAnswer?.(answers, false, back);
		}
		onMore?.();
		void go(nextQuestion(questions, answers, first.id));
	}

	function pick(i: number): void {
		const has = picked.includes(i);
		if (at?.kind === 'one') {
			picked = [i];
			answer(i);
		} else picked = has ? picked.filter((each) => each !== i) : [...picked, i];
	}
	const isPicked = (i: number) => picked.includes(i);
	/** Sent with a press of its own, rather than as it is chosen. */
	const typed = $derived(
		at?.kind === 'words'
			? words.trim() || undefined
			: at?.kind === 'any' && picked.length
				? [...picked].sort((a, b) => a - b)
				: undefined
	);
	const ready = $derived(typed !== undefined);
</script>

{#snippet more()}
	<Button variant="accent" onclick={goOn}>{t('surveys.more', { count: left })}</Button>
{/snippet}

<section class="card" aria-label={t('surveys.card')} data-testid="survey-card">
	<div class="head">
		<h2 bind:this={heading} tabindex="-1" aria-live="polite">
			{at ? at.ask : survey.thanks}
		</h2>
		<IconButton icon="close" label={t('surveys.close')} onclick={onClose} />
	</div>
	{#if at}
		{#if at.kind === 'stars'}
			{@const stars = answers[at.id]}
			<SurveyStars
				value={typeof stars === 'number' ? stars : 0}
				low={at.low}
				high={at.high}
				label={at.ask}
				onPick={answer}
			/>
		{:else if at.kind === 'yes-no'}
			<!-- An answer sent at one press, as Trevor picked (2026-12-31), not a choice kept in a form. -->
			<!-- eslint-disable grim/dropdown-choice -->
			<div class="two">
				<Button aria-pressed={answers[at.id] === true} onclick={() => answer(true)}
					>{t('surveys.yes')}</Button
				>
				<Button aria-pressed={answers[at.id] === false} onclick={() => answer(false)}
					>{t('surveys.no')}</Button
				>
			</div>
			<!-- eslint-enable grim/dropdown-choice -->
		{:else if at.kind === 'words'}
			<TextField
				label={t('surveys.answer')}
				hideLabel
				multiline
				rows={2}
				bind:value={words}
				maxlength={MAX_WORDS}
			/>
			{#if survey.back && signedIn}
				<Toggle label={t('surveys.writeBack')} checked={back} onChange={(on) => (back = on)} />
			{/if}
		{:else}
			<div class="chips">
				{#each at.choices as choice, i (choice)}
					<Chip pressed={isPicked(i)} onclick={() => pick(i)}
						>{#if isPicked(i)}<Icon name="check" />{/if}{choice}</Chip
					>
				{/each}
			</div>
		{/if}
		<!-- One row for whatever comes next, there from the start, so nothing moves. -->
		<div class="foot">
			{#if offered}
				<span class="muted">{t('surveys.thanks')}</span>{@render more()}
			{:else}
				<span class="muted">
					{#if at.kind === 'words'}{t(back ? 'surveys.named' : 'surveys.nameless')}
					{:else if at === first}
						{#if survey.gives.length}<Icon name="gift" />{/if}
						{#if questions.length > 1 || survey.gives.length}{offerWords(survey)}{/if}
					{:else}{t('surveys.place', { at: place, count: asked.length })}{/if}
				</span>
				{#if at.kind === 'words' || at.kind === 'any'}
					{#if ready || !at.skip}
						<Button variant="accent" disabled={!ready} onclick={() => answer(typed)}
							>{t(at.kind === 'words' ? 'surveys.send' : 'surveys.next')}</Button
						>
					{:else}<Button onclick={() => answer(undefined)}>{t('surveys.skip')}</Button>{/if}
				{:else if at.skip}
					<Button onclick={() => answer(undefined)}>{t('surveys.skip')}</Button>
				{/if}
			{/if}
		</div>
	{:else if got}
		<ul>
			{#each got.rewards as reward, i (i)}
				{@const result = got.results[i]}
				<li>
					{#each rewardLines(reward) as line, n (n)}<span>{line}</span>{/each}
					{#if result}<span class="muted">{resultWords(reward, result)}</span>{/if}
					{#if reward.kind === 'mark' && result?.state === 'done' && onShowMark}
						<Button
							variant="accent"
							icon="favourite"
							disabled={shownMark === reward.word}
							onclick={() => onShowMark(reward.word)}
							>{t(shownMark === reward.word ? 'codes.markShown' : 'codes.showMark')}</Button
						>
					{/if}
				</li>
			{/each}
		</ul>
	{:else if gift.state === 'sign-in'}
		<p>{t('surveys.signInFor', { gift: giftWords(survey.gives) })}</p>
		<div class="foot end">
			<Button variant="accent" onclick={onSignIn}>{t('surveys.signIn')}</Button>
		</div>
	{:else if gift.state === 'failed'}
		<p>{t('surveys.failed')}</p>
		<div class="foot end">
			<Button variant="accent" onclick={onRetry}>{t('surveys.again')}</Button>
		</div>
	{:else if gift.state === 'refused'}
		<p>{t(`surveys.refused.${gift.refusal}`)}</p>
	{:else if gift.state === 'coming'}
		<p>{t('surveys.coming')}</p>
	{/if}
</section>

<style>
	.card {
		display: grid;
		gap: var(--space-2);
		box-sizing: border-box;
		inline-size: 100%;
		padding: 0 var(--space-3) var(--space-2);
		border: 1px solid var(--accent);
		border-radius: var(--card-radius);
		background: var(--surface-raised);
		color: var(--on-surface);
		overflow-wrap: anywhere;
	}
	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		min-height: var(--tap-target);
		margin-inline-end: calc(-1 * var(--space-2));
	}
	h2 {
		margin: 0;
		padding-block: var(--space-2);
		outline: none;
		color: var(--heading);
		font: 600 1.05rem var(--font-heading);
	}
	p,
	ul {
		margin: 0;
		padding: 0 0 var(--space-1);
		list-style: none;
	}
	li {
		display: grid;
		gap: var(--space-1);
		justify-items: start;
	}
	.muted {
		color: var(--on-surface-muted);
		font-size: 0.85rem;
	}
	.two {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--space-2);
	}
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
	.foot {
		display: flex;
		gap: var(--space-3);
		align-items: center;
		justify-content: space-between;
		min-height: var(--tap-target);
	}
	.foot .muted {
		display: inline-flex;
		gap: var(--space-2);
		align-items: center;
	}
	.end {
		justify-content: start;
	}
</style>
