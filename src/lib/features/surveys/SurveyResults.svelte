<script lang="ts">
	import { untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { MAX_POST_TITLE } from '#lib/core/forum/forum.ts';
	import { tally, type Question } from '#lib/core/surveys/questions.ts';
	import {
		ANSWER_DEVICES,
		type AnswerDevice,
		type ShownAnswer,
		type SurveyAsk,
		type SurveyDetails
	} from '#lib/core/surveys/survey.ts';
	import AdminGate from '#lib/features/account/AdminGate.svelte';
	import { adminAccess } from '#lib/features/account/admin-access.svelte.ts';
	import { AccountApiError } from '#lib/features/account/account-api.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import { reportDialog } from '#lib/features/reports/report-dialog.svelte.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import { downloadFile, fileNameFor } from '#lib/ui/download.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import StatCards from '#lib/ui/layout/StatCards.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { answerList, answerWords } from './answer-list.ts';
	import { askSurveys, surveyDetails } from './surveys-api.ts';

	/** What people answered to one survey (plan M222): a bar for each answer, and their own words. */
	let { id }: { id: string } = $props();

	const access = $derived(adminAccess.current);
	let survey = $state.raw<SurveyDetails>();
	let failed = $state(false);
	let gone = $state(false);
	let busy = $state(false);
	let device = $state<'all' | AnswerDevice>('all');
	let version = $state('');
	let deleting = $state(false);
	let dropping = $state<ShownAnswer>();

	async function load(): Promise<void> {
		try {
			survey = await surveyDetails(id);
			failed = false;
		} catch (e) {
			if (e instanceof AccountApiError && e.status === 404) gone = true;
			else if (await adminAccess.stillAdmin()) failed = true;
		}
	}
	$effect(() => {
		if (access === 'open') untrack(() => void load());
	});

	async function change(ask: Exclude<SurveyAsk, { ask: 'one' }>): Promise<boolean> {
		busy = true;
		try {
			await askSurveys(ask);
			return true;
		} catch (e) {
			toast(t('surveys.changeFailed'), errorMessage(e));
			return false;
		} finally {
			busy = false;
		}
	}
	async function remove(): Promise<void> {
		if (await change({ ask: 'remove', id })) await goto(resolve('/surveys'));
	}
	async function drop({ id: answer }: ShownAnswer): Promise<void> {
		if (await change({ ask: 'drop-answer', id, answer })) await load();
	}

	const all = $derived(survey?.answers ?? []);
	const versions = $derived([...new Set(all.map((each) => each.version))].filter(Boolean).sort());
	const shown = $derived(
		all.filter(
			(each) =>
				(device === 'all' || each.device === device) && (!version || each.version === version)
		)
	);
	const share = (n: number, of: number) => intl.number(of ? n / of : 0, { style: 'percent' });
	const stats = $derived(
		survey
			? [
					{ label: t('surveys.stat.saw'), value: intl.number(survey.seen) },
					{ label: t('surveys.stat.started'), value: intl.number(survey.started) },
					{ label: t('surveys.stat.finished'), value: intl.number(survey.finished) },
					{ label: t('surveys.stat.gifts'), value: intl.number(survey.gifts) }
				]
			: []
	);
	const yesNo = { yes: t('surveys.yes'), no: t('surveys.no') };

	/** One bar's name, as a sighted person and a reader get it. */
	const nameOf = (question: Question, value: number | boolean) =>
		question.kind === 'stars'
			? t('surveys.stars', { count: Number(value) })
			: answerWords(question, value, yesNo);

	/** Who wrote it: the device, the version and how they answered the first question. */
	function from(answer: ShownAnswer): string {
		const [first] = survey?.settings.questions ?? [];
		const start = first?.kind === 'words' ? undefined : answer.answers[first?.id];
		return [
			t(`surveys.from.${answer.device}`),
			answer.version,
			first?.kind === 'stars' && typeof start === 'number'
				? t('surveys.stars', { count: start })
				: first && answerWords(first, start, yesNo)
		]
			.filter(Boolean)
			.join(' · ');
	}

	/** Asks for it on the App requests board, with the words but nothing about who wrote them. */
	function request(question: Question, words: string): void {
		const title = words.length > MAX_POST_TITLE ? `${words.slice(0, MAX_POST_TITLE - 1)}…` : words;
		reportDialog.show({ title, body: `${question.ask}\n\n${words}` });
	}

	function download(): void {
		if (!survey) return;
		const { name, questions } = survey.settings;
		const text = answerList(questions, shown, {
			...yesNo,
			done: t('surveys.csv.done'),
			device: t('surveys.csv.device'),
			version: t('surveys.csv.version')
		});
		downloadFile(fileNameFor(name, 'answers', 'csv'), text, 'text/csv');
	}
</script>

<Page
	title={survey?.settings.name ?? t('surveys.answers')}
	crumbs={[{ label: t('surveys.title'), href: resolve('/surveys') }]}
	more={[
		{
			value: 'like',
			label: t('surveys.like'),
			icon: 'copy',
			disabled: !survey,
			onSelect: () => void goto(resolve(`/surveys/new-survey#like=${id}`))
		},
		{
			value: 'delete',
			label: t('surveys.delete'),
			icon: 'remove',
			danger: true,
			disabled: !survey,
			onSelect: () => (deleting = true)
		}
	]}
>
	{#snippet toolbar()}
		<Select
			label={t('surveys.device')}
			hideLabel
			value={device}
			options={[
				{ value: 'all', label: t('surveys.everyDevice') },
				...ANSWER_DEVICES.map((value) => ({ value, label: t(`surveys.from.${value}`) }))
			]}
			onChange={(value) => (device = value)}
		/>
		<Select
			label={t('surveys.csv.version')}
			hideLabel
			value={version}
			options={[
				{ value: '', label: t('surveys.everyVersion') },
				...versions.map((value) => ({ value, label: value }))
			]}
			onChange={(value) => (version = value)}
		/>
	{/snippet}
	{#snippet actions()}
		<IconButton
			icon="download"
			label={t('surveys.download')}
			disabled={!all.length}
			onclick={download}
		/>
		<IconButton
			icon="edit"
			label={t('surveys.edit')}
			href={resolve(`/surveys/new-survey#edit=${id}`)}
		/>
	{/snippet}
	<AdminGate text={t('surveys.adminsOnly')} {failed} onRetry={() => void load()}>
		{#if gone}
			<NoneState icon="feedback" text={t('surveys.gone')} />
		{:else if survey}
			<div class="top">
				<StatCards {stats} testid="survey-stats" />
				<Toggle
					label={t('surveys.running')}
					checked={survey.on}
					disabled={busy}
					onChange={async (on) => {
						if (await change({ ask: 'switch', id, on })) await load();
					}}
				/>
			</div>
			<div class="questions">
				{#each survey.settings.questions as question (question.id)}
					{@const { people, counts, average } = tally(
						question,
						shown.map(({ answers }) => answers)
					)}
					{@const most = Math.max(1, ...counts.map(({ n }) => n))}
					<PageSection title={question.ask}>
						{#snippet aside()}
							<span class="muted">
								{#if average !== undefined}<strong
										>{t('surveys.average', {
											number: intl.number(Math.round(average * 10) / 10),
											of: 5
										})}</strong
									>
								{/if}
								{t('surveys.people', { count: people })}
							</span>
						{/snippet}
						{#if question.kind === 'words'}
							<ul>
								{#each shown.filter(({ answers }) => question.id in answers) as answer (answer.id)}
									{@const words = String(answer.answers[question.id])}
									<li>
										<div>
											<p>{words}</p>
											<span class="muted">
												{#if answer.account}<a href={resolve(`/accounts#${answer.account.id}`)}
														>{answer.account.username ?? answer.account.id}</a
													> ·
												{/if}
												{from(answer)}
											</span>
										</div>
										<div class="does">
											<Button icon="add" onclick={() => request(question, words)}
												>{t('surveys.request')}</Button
											>
											<DeleteButton
												label={t('surveys.drop')}
												disabled={busy}
												onclick={() => (dropping = answer)}
											/>
										</div>
									</li>
								{:else}<NoneState as="li" icon="feedback" text={t('surveys.none')} />{/each}
							</ul>
						{:else}
							<dl>
								{#each counts as { value, n } (value)}
									<div>
										<dt>{nameOf(question, value)}</dt>
										<dd class="bar" aria-hidden="true">
											<span style:inline-size="{(n / most) * 100}%"></span>
										</dd>
										<dd class="n">{intl.number(n)}</dd>
										<dd class="n muted">{share(n, people)}</dd>
									</div>
								{/each}
							</dl>
						{/if}
					</PageSection>
				{/each}
			</div>
		{/if}
	</AdminGate>
</Page>

<ConfirmDialog
	bind:open={deleting}
	title={t('surveys.deleteAsk', { name: survey?.settings.name ?? '' })}
	description={t('surveys.deleteLine')}
	danger
	onConfirm={() => void remove()}
/>
<ConfirmDialog
	bind:open={() => !!dropping, (open) => open || (dropping = undefined)}
	title={t('surveys.dropAsk')}
	description={t('surveys.dropLine')}
	danger
	onConfirm={() => dropping && void drop(dropping)}
/>

<style>
	.top {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-4) var(--space-6);
		align-items: center;
		justify-content: space-between;
		margin-bottom: var(--space-5);
	}
	.questions {
		display: grid;
		gap: var(--space-6);
		align-items: start;
	}
	dl,
	dd,
	p,
	ul {
		margin: 0;
	}
	ul {
		padding: 0;
		list-style: none;
	}
	dl {
		display: grid;
		gap: var(--space-2);
	}
	dl > div {
		display: grid;
		grid-template-columns: 9rem 1fr 2.5rem 3rem;
		gap: var(--space-2);
		align-items: center;
	}
	.n {
		font-variant-numeric: tabular-nums;
		text-align: end;
	}
	.bar {
		block-size: 0.75rem;
	}
	.bar span {
		display: block;
		block-size: 100%;
		border-radius: 0 0.25rem 0.25rem 0;
		background: var(--heading);
	}
	.muted {
		color: var(--on-surface-muted);
		font-size: 0.9rem;
	}
	strong {
		margin-inline-end: var(--space-2);
		color: var(--heading);
	}
	li {
		display: grid;
		gap: var(--space-2);
		padding: var(--space-3) 0;
		border-top: 1px solid var(--border);
	}
	li p {
		white-space: pre-line;
		overflow-wrap: anywhere;
	}
	.does {
		display: flex;
		gap: var(--space-2);
	}
	@media (min-width: 60rem) {
		.questions {
			grid-template-columns: 1fr 1fr;
		}
		li {
			grid-template-columns: 1fr auto;
			align-items: center;
		}
	}
</style>
