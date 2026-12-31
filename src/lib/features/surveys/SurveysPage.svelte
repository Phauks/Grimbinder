<script lang="ts">
	import { untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { surveyState, type SurveySummary } from '#lib/core/surveys/survey.ts';
	import AdminGate from '#lib/features/account/AdminGate.svelte';
	import { adminAccess } from '#lib/features/account/admin-access.svelte.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import Menu from '#lib/ui/primitives/Menu.svelte';
	import Meter from '#lib/ui/primitives/Meter.svelte';
	import DataTable from '#lib/ui/table/DataTable.svelte';
	import type { DataColumn } from '#lib/ui/table/data-column.ts';
	import { READY_SURVEYS } from './survey-draft.ts';
	import { whenWords } from './survey-words.ts';
	import { askSurveys } from './surveys-api.ts';

	/** The surveys admins built (plan M222), newest first; each opens its answers. */
	const access = $derived(adminAccess.current);
	let surveys = $state.raw<SurveySummary[]>();
	let failed = $state(false);

	async function load(): Promise<void> {
		try {
			({ surveys } = await askSurveys({ ask: 'list' }));
			failed = false;
		} catch {
			if (await adminAccess.stillAdmin()) failed = true;
		}
	}
	$effect(() => {
		if (access === 'open') untrack(() => void load());
	});

	const stateOf = ({ settings, on, started }: SurveySummary) =>
		surveyState(settings, on, started, Date.now());
	function stateWords(survey: SurveySummary): string {
		const state = stateOf(survey);
		return state === 'not-yet'
			? t('surveys.starts', { date: intl.date(survey.settings.from) })
			: t(`surveys.state.${state}`);
	}
	const countWords = ({ started, settings: { stop } }: SurveySummary) =>
		t('surveys.countOf', { have: intl.number(started), of: intl.number(stop) });
	const lastDay = ({ settings: { until } }: SurveySummary) =>
		until === null ? t('surveys.noEnd') : intl.date(until);

	const starts = [
		{
			value: 'blank',
			label: t('surveys.start.blank'),
			onSelect: () => void goto(resolve('/surveys/new-survey'))
		},
		...READY_SURVEYS.map((which, i) => ({
			value: which,
			label: t(`surveys.start.${which}`),
			divider: i === 0,
			onSelect: () => void goto(resolve(`/surveys/new-survey#start=${which}`))
		}))
	];

	type Column = 'name' | 'when' | 'count' | 'until' | 'state';
	const columns = $derived<DataColumn<Column, SurveySummary>[]>([
		{
			id: 'name',
			label: t('surveys.name'),
			rowHeader: true,
			flush: true,
			width: 'minmax(11rem, 26fr)',
			value: ({ settings }) => settings.name
		},
		{
			id: 'when',
			label: t('surveys.when'),
			flush: true,
			wide: true,
			width: 'minmax(10rem, 26fr)',
			value: ({ settings }) => whenWords(settings.when)
		},
		{
			id: 'count',
			label: t('surveys.count'),
			flush: true,
			secondLine: true,
			width: 'minmax(7rem, 16fr)',
			value: countWords
		},
		{
			id: 'until',
			label: t('surveys.lastDay'),
			flush: true,
			wide: true,
			width: 'minmax(8rem, 15fr)',
			value: lastDay
		},
		{
			id: 'state',
			label: t('surveys.state'),
			flush: true,
			secondLine: true,
			width: 'minmax(7rem, 13fr)',
			value: stateWords
		}
	]);
</script>

<Page>
	{#snippet actions()}<Menu icon="add" label={t('surveys.new')} items={starts} />{/snippet}
	<AdminGate text={t('surveys.adminsOnly')} {failed} onRetry={() => void load()}>
		<DataTable
			label={t('surveys.title')}
			{columns}
			rows={surveys ?? []}
			key={({ id }) => id}
			narrow="hide"
			fit="container"
			hideKey="surveys"
			pageSize={50}
			none={surveys
				? { icon: 'feedback', text: t('surveys.empty') }
				: { text: t('account.loading') }}
			testid="surveys"
		>
			{#snippet cell(survey, column)}
				<a
					class="open"
					class:past={['ended', 'full', 'off'].includes(stateOf(survey))}
					tabindex={column.id === 'name' ? undefined : -1}
					href={resolve('/surveys/[id]', { id: survey.id })}
				>
					{#if column.id === 'name'}
						<span class="name">{survey.settings.name}</span>
						<span class="muted"
							>{t('surveys.questions', { count: survey.settings.questions.length })}</span
						>
					{:else if column.id === 'when'}{whenWords(survey.settings.when)}
					{:else if column.id === 'count'}
						{countWords(survey)}
						<span class="meter"
							><Meter
								have={survey.started}
								of={survey.settings.stop}
								quiet={stateOf(survey) !== 'on'}
							/></span
						>
					{:else if column.id === 'until'}{lastDay(survey)}
					{:else}{stateWords(survey)}{/if}
				</a>
			{/snippet}
		</DataTable>
	</AdminGate>
</Page>

<style>
	.open {
		display: grid;
		gap: var(--space-1);
		align-content: center;
		width: 100%;
		height: 100%;
		min-height: var(--tap-target);
		padding: var(--space-2) 0;
		color: inherit;
		text-decoration: none;
	}
	.past,
	.muted {
		color: var(--on-surface-muted);
	}
	.name {
		font-weight: 600;
	}
	.muted {
		font-size: 0.9em;
	}
	.meter {
		max-width: 9rem;
	}
</style>
