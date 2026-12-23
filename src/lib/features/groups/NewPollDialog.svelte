<script lang="ts">
	import { MediaQuery } from 'svelte/reactivity';
	import { untrack } from 'svelte';
	import {
		MAX_POLL_ANSWER,
		MAX_POLL_ANSWERS,
		MAX_POLL_QUESTION,
		MIN_POLL_ANSWERS,
		POLL_DAYS,
		POLL_KINDS,
		parsePollDraft,
		type PollDraft,
		type PollKind
	} from '#lib/core/polls/polls.ts';
	import { gameOptions, ownGameIdOf } from '#lib/features/modes/game-choice.ts';
	import { dayText, timeText } from '#lib/features/schedule/schedule-text.ts';
	import {
		dayKey,
		defaultStart,
		partsOf,
		scheduleDays,
		scheduleTimes,
		startOf
	} from '#lib/features/schedule/schedule-when.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';

	/**
	 * New poll (Trevor, 2026-12-22): a question, and answers that are nights, games or your own
	 * words. A Dialog on a computer, a sheet on a phone.
	 */
	let {
		open = $bindable(false),
		onPost
	}: {
		open?: boolean;
		/** Posts it; false when that failed, and the form stays as it was. */
		onPost: (draft: PollDraft) => Promise<boolean>;
	} = $props();

	const wide = new MediaQuery('min-width: 56rem', true);
	const START_ROWS = 3;

	/** One answer's row, filled in for every kind, so changing the kind loses nothing typed. */
	interface Row {
		id: number;
		day: string;
		minutes: number;
		game: string;
		words: string;
	}

	/** The app's own games: one made on a device is nothing the others could read. */
	const games = $derived(gameOptions().filter(({ value }) => ownGameIdOf(value) === undefined));

	let question = $state('');
	let kind = $state<PollKind>('times');
	let days = $state<PollDraft['days']>(3);
	let rows = $state<Row[]>([]);
	let saving = $state(false);
	let now = $state(Date.now());
	let made = 0;

	const dates = $derived(scheduleDays(now));

	/** The next night, or game, no row has yet. */
	function newRow(): Row {
		const { day: first, minutes } = partsOf(defaultStart(now));
		const last = rows.at(-1);
		const from = dates.findIndex((d) => dayKey(d) === last?.day);
		const day = from < 0 ? first : dayKey(dates[Math.min(from + 1, dates.length - 1)]);
		const game = games.find(({ value }) => !rows.some((row) => row.game === value)) ?? games[0];
		return {
			id: made++,
			day,
			minutes: last?.minutes ?? minutes,
			game: game.value,
			words: ''
		};
	}

	// A new poll each time it opens.
	$effect(() => {
		if (!open) return;
		untrack(() => {
			now = Date.now();
			question = '';
			kind = 'times';
			days = 3;
			rows = [];
			for (let i = 0; i < START_ROWS; i++) rows.push(newRow());
		});
	});

	const dayOptions = $derived(dates.map((d, i) => ({ value: dayKey(d), label: dayText(d, i) })));
	const timeOptions = scheduleTimes().map((m) => ({ value: String(m), label: timeText(m) }));
	const kindOptions = POLL_KINDS.map((k) => ({ value: k, label: t(`groups.polls.kind.${k}`) }));
	const ENDS = {
		1: 'groups.polls.ends.day',
		3: 'groups.polls.ends.days',
		7: 'groups.polls.ends.week'
	} as const;
	const endOptions = POLL_DAYS.map((d) => ({ value: String(d), label: t(ENDS[d]) }));

	const answers = $derived(
		rows
			.map((row) =>
				kind === 'times'
					? String(startOf(row.day, row.minutes))
					: kind === 'games'
						? row.game
						: row.words.trim()
			)
			.filter(Boolean)
	);
	const ready = $derived(question.trim().length > 0 && answers.length >= MIN_POLL_ANSWERS);

	async function post(): Promise<void> {
		if (!ready || saving) return;
		if (kind === 'times' && answers.some((at) => Number(at) <= Date.now())) {
			toast(t('groups.polls.past'));
			return;
		}
		const draft = parsePollDraft({ question, kind, answers, days }, Date.now());
		if (!draft) {
			toast(t('groups.polls.same'));
			return;
		}
		saving = true;
		if (await onPost(draft)) open = false;
		saving = false;
	}
</script>

{#snippet form()}
	<div class="form" data-testid="poll-form">
		<TextField
			label={t('groups.polls.question')}
			bind:value={question}
			maxlength={MAX_POLL_QUESTION}
		/>
		<Select
			label={t('groups.polls.answers')}
			value={kind}
			options={kindOptions}
			onChange={(v) => (kind = v)}
		/>
		{#each rows as row, i (row.id)}
			<div class="row" data-kind={kind}>
				{#if kind === 'times'}
					<Select
						label={t('groups.polls.dateOf', { n: i + 1 })}
						hideLabel
						value={row.day}
						options={dayOptions}
						onChange={(v) => (row.day = v)}
					/>
					<Select
						label={t('groups.polls.timeOf', { n: i + 1 })}
						hideLabel
						value={String(row.minutes)}
						options={timeOptions}
						onChange={(v) => (row.minutes = Number(v))}
					/>
				{:else if kind === 'games'}
					<Select
						label={t('groups.polls.answerOf', { n: i + 1 })}
						hideLabel
						value={row.game}
						options={games}
						onChange={(v) => (row.game = v)}
					/>
				{:else}
					<TextField
						label={t('groups.polls.answerOf', { n: i + 1 })}
						hideLabel
						bind:value={row.words}
						maxlength={MAX_POLL_ANSWER}
					/>
				{/if}
				<DeleteButton
					label={t('groups.polls.removeAnswer', { n: i + 1 })}
					disabled={rows.length <= MIN_POLL_ANSWERS}
					onclick={() => (rows = rows.filter(({ id }) => id !== row.id))}
				/>
			</div>
		{/each}
		<Button
			variant="quiet"
			icon="add"
			disabled={rows.length >= MAX_POLL_ANSWERS}
			onclick={() => rows.push(newRow())}>{t(`groups.polls.add.${kind}`)}</Button
		>
		<Select
			label={t('groups.polls.ends')}
			value={String(days)}
			options={endOptions}
			onChange={(v) => (days = POLL_DAYS.find((d) => String(d) === v) ?? days)}
		/>
	</div>
{/snippet}

{#snippet buttons()}
	<ModalActions
		onCancel={() => (open = false)}
		onConfirm={() => void post()}
		disabled={!ready || saving}
		confirmLabel={t('groups.polls.post')}
		confirmIcon="add"
	/>
{/snippet}

{#if wide.current}
	<Dialog bind:open title={t('groups.polls.new')} scroll>
		{@render form()}
		{#snippet actions()}{@render buttons()}{/snippet}
	</Dialog>
{:else}
	<BottomSheet bind:open title={t('groups.polls.new')} height="92dvh">
		{@render form()}
		<div class="sheet-actions">{@render buttons()}</div>
	</BottomSheet>
{/if}

<style>
	.form {
		display: grid;
		gap: var(--space-3);
	}
	.row {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		gap: var(--space-2);
		align-items: center;
	}
	.row[data-kind='times'] {
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto;
	}
	.sheet-actions {
		padding-block-start: var(--space-4);
	}
</style>
