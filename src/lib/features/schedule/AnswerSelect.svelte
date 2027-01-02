<script lang="ts">
	import { resolve } from '$app/paths';
	import type { ScheduleSummary } from '#lib/core/schedule/schedule.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import { answerOf, answerOptions, type Answer } from './answers.ts';
	import type { RowAnswers } from './row-answers.svelte.ts';

	/** Your answer to a scheduled game, at the end of its row; Open for its host. */
	let { game, answers }: { game: ScheduleSummary; answers: RowAnswers } = $props();

	/** As wide as the longest answer, so a row never moves on a pick. */
	const ANSWER_CHARS = 8;

	/** Taking an answer back is listed once there is one. */
	const options = $derived.by(() => {
		const full = game.going >= game.seats;
		// A row has less room than the page: the waiting list goes by a short name.
		const list = answerOptions(game.role, full, 'schedule.waitlist').map((option) =>
			option.value === 'declined' ? { ...option, description: t('schedule.declinedHint') } : option
		);
		return answerOf(game.role) ? [...list, { value: '', label: t('schedule.noAnswer') }] : list;
	});
</script>

{#if game.role === 'host'}
	<Button href={resolve('/scheduled/[id]', { id: game.id })}>{t('schedule.open')}</Button>
{:else}
	<Select
		label={t('schedule.answerLabel', { name: game.name })}
		hideLabel
		placeholder={t('schedule.answerShort')}
		value={answerOf(game.role) || undefined}
		{options}
		disabled={account.status === 'checking' || answers.busy[game.id]}
		chars={ANSWER_CHARS}
		listFitsTrigger={false}
		testid="coming-up-answer"
		onChange={(value) => answers.answer(game, value as Answer | '')}
	/>
{/if}
