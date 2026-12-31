<script lang="ts">
	import {
		hasChoices,
		MAX_ASK,
		MAX_CHOICE,
		MAX_CHOICES,
		MAX_END,
		MIN_CHOICES,
		type Question
	} from '#lib/core/surveys/questions.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { questionReady } from './survey-draft.ts';

	/** One question of a survey: what it asks, what there is to choose, and who is asked it. */
	let open = $state(false);
	let question = $state<Question>();
	/** The first is always asked, and closing the card skips it. */
	let first = $state(false);
	/** Why it can follow a low answer: undefined where the first question has none. */
	let onlyAfter = $state<'surveys.onlyStars' | 'surveys.onlyNo'>();
	let done: ((question: Question) => void) | undefined;

	export function edit(
		start: Question,
		at: { first: boolean; firstKind?: Question['kind'] },
		onDone: (question: Question) => void
	): void {
		question = $state.snapshot(start) as Question;
		first = at.first;
		onlyAfter =
			at.firstKind === 'stars'
				? 'surveys.onlyStars'
				: at.firstKind === 'yes-no'
					? 'surveys.onlyNo'
					: undefined;
		done = onDone;
		open = true;
	}
	const ready = $derived(!!question && questionReady(question));

	function confirm(): void {
		if (!question || !ready) return;
		done?.($state.snapshot(question) as Question);
		open = false;
	}
</script>

<Dialog bind:open title={question ? t(`surveys.kind.${question.kind}`) : ''}>
	{#if question}
		<div class="fields" data-testid="survey-question">
			<TextField label={t('surveys.question')} bind:value={question.ask} maxlength={MAX_ASK} />
			{#if question.kind === 'stars'}
				<div class="pair">
					<TextField label={t('surveys.low')} bind:value={question.low} maxlength={MAX_END} />
					<TextField label={t('surveys.high')} bind:value={question.high} maxlength={MAX_END} />
				</div>
			{:else if hasChoices(question.kind)}
				<h3>{t('surveys.answersLabel')}</h3>
				{#each question.choices.keys() as i (i)}
					<div class="choice">
						<TextField
							label={t('surveys.answerNumber', { number: i + 1 })}
							hideLabel
							bind:value={question.choices[i]}
							maxlength={MAX_CHOICE}
						/>
						<DeleteButton
							label={t('surveys.removeAnswer', { number: i + 1 })}
							disabled={question.choices.length <= MIN_CHOICES}
							onclick={() => question?.choices.splice(i, 1)}
						/>
					</div>
				{/each}
				<Button
					variant="quiet"
					icon="add"
					disabled={question.choices.length >= MAX_CHOICES}
					onclick={() => question?.choices.push('')}>{t('surveys.addAnswer')}</Button
				>
			{/if}
			{#if question.kind === 'words'}<p>{t('surveys.nothingPrivate')}</p>{/if}
			<Select
				label={t('surveys.askIt')}
				value={question.lowOnly ? 'low' : 'always'}
				disabled={first || !onlyAfter}
				options={[
					{ value: 'always', label: t('surveys.always') },
					{ value: 'low', label: t(onlyAfter ?? 'surveys.onlyStars') }
				]}
				onChange={(value) => question && (question.lowOnly = value === 'low')}
			/>
			<Toggle
				label={t('surveys.skipSwitch')}
				checked={!first && question.skip}
				disabled={first}
				onChange={(on) => question && (question.skip = on)}
			/>
		</div>
	{/if}
	{#snippet actions()}
		<ModalActions onCancel={() => (open = false)} onConfirm={confirm} disabled={!ready} />
	{/snippet}
</Dialog>

<style>
	.fields {
		display: grid;
		gap: var(--space-3);
		align-content: start;
	}
	.pair {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--space-3);
		align-items: end;
	}
	.choice {
		display: grid;
		grid-template-columns: 1fr auto;
		gap: var(--space-2);
		align-items: center;
	}
	p {
		margin: 0;
		color: var(--on-surface-muted);
	}
	h3 {
		margin: 0;
		font-size: 1rem;
	}
</style>
