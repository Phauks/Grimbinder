<script lang="ts">
	import { untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { AGES } from '#lib/core/ages.ts';
	import {
		MAX_QUESTIONS,
		QUESTION_KINDS,
		type Question,
		type QuestionKind
	} from '#lib/core/surveys/questions.ts';
	import type { SurveyDid } from '#lib/core/surveys/record.ts';
	import {
		liveSurvey,
		MAX_ANSWERS,
		MAX_SECONDS,
		MAX_SURVEY_HEADING,
		MAX_SURVEY_NAME,
		MAX_TIMES,
		SURVEY_DEVICES,
		SURVEY_REWARDS,
		SURVEY_SHARES,
		SURVEY_THEN,
		SURVEY_WHO,
		type SurveyWhen
	} from '#lib/core/surveys/survey.ts';
	import { SURVEY_GAP_MS } from '#lib/core/surveys/due.ts';
	import AdminGate from '#lib/features/account/AdminGate.svelte';
	import { adminAccess } from '#lib/features/account/admin-access.svelte.ts';
	import { dayOf, endOfDay, startOfDay } from '#lib/features/codes/code-draft.ts';
	import CountField from '#lib/features/codes/CountField.svelte';
	import GivesList from '#lib/features/codes/GivesList.svelte';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import { PAGE_NAMES } from '#lib/features/shell/page-names.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
	import ItemRow from '#lib/ui/layout/ItemRow.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Combobox from '#lib/ui/primitives/Combobox.svelte';
	import DateField from '#lib/ui/primitives/DateField.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Menu from '#lib/ui/primitives/Menu.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import Tabs from '#lib/ui/primitives/Tabs.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import QuestionDialog from './QuestionDialog.svelte';
	import {
		blankQuestion,
		blankSurvey,
		likeSurvey,
		READY_SURVEYS,
		readySurvey,
		whatsWrong,
		type SurveyTab
	} from './survey-draft.ts';
	import { pageLabel } from './when-words.ts';
	import SurveyCard from './SurveyCard.svelte';
	import { askSurveys } from './surveys-api.ts';
	import type { GiftState } from './surveys.svelte.ts';

	/**
	 * Building a survey, or changing one (plan M222; Trevor, 2026-12-29: "a way we can build in
	 * feedback and surveys into the app"): its questions, when it shows, who gets it and what they
	 * get for it, beside the very card people see. `/surveys/new-survey#start=<ready-made one>`,
	 * `#like=<id>` starts from another's settings and `#edit=<id>` changes one.
	 */
	let s = $state(blankSurvey(Date.now()));
	/** The survey being changed; undefined for a new one. */
	let editing = $state<string>();
	/** Someone has answered, so its questions stay as they were asked. */
	let locked = $state(false);
	let tab = $state<SurveyTab>('questions');
	let busy = $state(false);
	let failed = $state(false);
	let ready = $state(false);
	let previewing = $state(false);
	let questionDialog = $state<ReturnType<typeof QuestionDialog>>();
	const title = $derived(t(editing ? 'surveys.edit' : 'surveys.new'));

	const access = $derived(adminAccess.current);
	$effect(() => {
		if (access === 'open') untrack(() => void start());
	});

	async function start(): Promise<void> {
		const [, how, what] = /^#(start|like|edit)=([\w-]+)$/.exec(location.hash) ?? [];
		const made = READY_SURVEYS.find((each) => each === what);
		if (how === 'start' && made && !ready) s = readySurvey(made, Date.now());
		if (!how || how === 'start' || ready) {
			ready = true;
			return;
		}
		try {
			const { surveys } = await askSurveys({ ask: 'list' });
			const from = surveys.find(({ id }) => id === what);
			if (from && how === 'edit') {
				s = structuredClone(from.settings);
				editing = from.id;
				locked = from.started > 0;
			} else if (from) s = likeSurvey(structuredClone(from.settings), Date.now());
			failed = false;
			ready = true;
		} catch {
			failed = true;
		}
	}

	async function make(): Promise<void> {
		const settings = $state.snapshot(s) as typeof s;
		const wrong = whatsWrong(settings);
		if (wrong) {
			tab = wrong.tab;
			toast(wrong.words);
			return;
		}
		busy = true;
		try {
			const answer = await askSurveys(
				editing ? { ask: 'change', id: editing, settings } : { ask: 'make', settings }
			);
			toast(t(editing ? 'surveys.saved' : 'surveys.made'));
			const id = editing ?? answer.made;
			await goto(id ? resolve('/surveys/[id]', { id }) : resolve('/surveys'));
		} catch (e) {
			toast(t(editing ? 'surveys.changeFailed' : 'surveys.makeFailed'), errorMessage(e));
		} finally {
			busy = false;
		}
	}

	const KIND_ICONS: Record<QuestionKind, IconSlot> = {
		stars: 'favourite',
		'yes-no': 'check',
		one: 'asksChoices',
		any: 'asksChoices',
		words: 'edit'
	};
	const kinds = $derived(
		QUESTION_KINDS.map((kind) => ({
			value: kind,
			label: t(`surveys.kind.${kind}`),
			icon: KIND_ICONS[kind],
			disabled: s.questions.length >= MAX_QUESTIONS,
			onSelect: () =>
				questionDialog?.edit(
					blankQuestion(kind),
					{ first: !s.questions.length, firstKind: s.questions[0]?.kind },
					(question) => s.questions.push(question)
				)
		}))
	);
	const edit = (i: number) =>
		questionDialog?.edit(
			s.questions[i],
			{ first: i === 0, firstKind: s.questions[0].kind },
			(question) => (s.questions[i] = question)
		);
	function moveUp(i: number): void {
		const [question] = s.questions.splice(i, 1);
		s.questions.splice(i - 1, 0, question);
		// The first is asked of everyone.
		s.questions[0].lowOnly = false;
	}

	/** What a question's row says about it. */
	function about(question: Question, i: number): string {
		const { kind, low, high, choices, lowOnly, skip } = question;
		const facts = [t(`surveys.kind.${kind}`)];
		if (low && high) facts.push(t('surveys.starsEnds', { low, high }));
		if (choices.length) facts.push(t('surveys.choices', { count: choices.length }));
		if (lowOnly)
			facts.push(t(s.questions[0].kind === 'yes-no' ? 'surveys.onlyNo' : 'surveys.onlyStars'));
		if (skip && i > 0) facts.push(t('surveys.canSkip'));
		return facts.join(' · ');
	}

	const whens: Record<SurveyWhen['kind'], () => SurveyWhen> = {
		did: () => ({ kind: 'did', did: 'finished', first: true, times: 1, then: 'next' }),
		page: () => ({ kind: 'page', page: '/', seconds: 20 }),
		any: () => ({ kind: 'any' })
	};
	const DID: Record<'playing' | 'hosting' | 'making' | 'account', SurveyDid[]> = {
		playing: ['finished', 'left-early', 'left-call'],
		hosting: ['hosted', 'never-started'],
		making: ['published', 'unsaved'],
		account: ['signed-up', 'came-back']
	};
	const dids = (Object.keys(DID) as (keyof typeof DID)[]).flatMap((group) =>
		DID[group].map((value) => ({
			value,
			label: t(`surveys.did.${value}`),
			group: t(`surveys.group.${group}`)
		}))
	);
	/** Every page with a name of its own, but the ones only admins see. */
	const ADMIN_PAGES = ['/reports', '/live-games', '/game-history', '/accounts', '/server', '/team'];
	const pages = ['/', ...Object.keys(PAGE_NAMES)]
		.filter((page) => !ADMIN_PAGES.includes(page) && !/^\/(codes|surveys|admin-log)\b/.test(page))
		.map((value) => ({ value, label: pageLabel(value) }))
		.sort((a, b) => a.label.localeCompare(b.label));

	/** The card starts again when what it asks changes, or by its button. */
	let run = $state(0);
	let ended = $state(false);
	const live = $derived(liveSurvey('preview', $state.snapshot(s) as typeof s, 0));
	const shape = $derived(`${run} ${s.questions.map(({ id, kind }) => id + kind).join()}`);
	const got = $derived<GiftState>(
		live.gives.length
			? {
					state: 'got',
					gift: {
						rewards: live.gives,
						results: live.gives.map(({ kind }) =>
							kind === 'pro' ? { state: 'waits' } : { state: 'done' }
						)
					}
				}
			: { state: 'none' }
	);
	function restart(): void {
		run++;
		ended = false;
	}
</script>

{#snippet preview()}
	<div class="previews" data-testid="survey-preview">
		<div>
			<div class="over">
				<h2>{t('surveys.whatTheySee')}</h2>
				<IconButton icon="undo" label={t('surveys.restart')} onclick={restart} />
			</div>
			{#if live.questions.length}
				{#key shape}
					<SurveyCard
						survey={live}
						signedIn
						gift={ended ? got : undefined}
						onEnd={() => (ended = true)}
						onClose={restart}
					/>
				{/key}
			{:else}<NoneState icon="feedback" text={t('surveys.wrong.questions')} />{/if}
		</div>
		{#if tab === 'thanks' && live.questions.length}
			<div>
				<h2>{t('surveys.after')}</h2>
				<SurveyCard survey={live} finished gift={got} />
			</div>
		{/if}
	</div>
{/snippet}

{#snippet panel(shownTab: SurveyTab)}
	<div class="panel">
		{#if shownTab === 'questions'}
			<TextField label={t('surveys.nameHidden')} bind:value={s.name} maxlength={MAX_SURVEY_NAME} />
			{#if locked}<p class="hint">{t('surveys.locked')}</p>{/if}
			<ul data-testid="survey-questions" inert={locked} class:locked>
				{#each s.questions as question, i (question.id)}
					<ItemRow
						icon={KIND_ICONS[question.kind]}
						name={question.ask}
						line={about(question, i)}
						onclick={() => edit(i)}
					>
						{#snippet end()}
							<IconButton
								icon="moveUp"
								label={t('surveys.up', { name: question.ask })}
								disabled={i === 0}
								onclick={() => moveUp(i)}
							/>
							<DeleteButton
								label={t('surveys.remove', { name: question.ask })}
								onclick={() => {
									s.questions.splice(i, 1);
									if (s.questions[0]) s.questions[0].lowOnly = false;
								}}
							/>
						{/snippet}
					</ItemRow>
				{/each}
			</ul>
			<Menu label={t('surveys.addQuestion')} items={kinds} disabled={locked}>
				{#snippet trigger()}<span class="add"><Icon name="add" /> {t('surveys.addQuestion')}</span
					>{/snippet}
			</Menu>
		{:else if shownTab === 'when'}
			<Select
				label={t('surveys.when')}
				value={s.when.kind}
				options={(['did', 'page', 'any'] as const).map((value) => ({
					value,
					label: t(`surveys.when.${value}`)
				}))}
				onChange={(kind) => kind !== s.when.kind && (s.when = whens[kind]())}
			/>
			{#if s.when.kind === 'did'}
				{@const when = s.when}
				<Select
					label={t('surveys.did')}
					value={when.did}
					options={dids}
					onChange={(did) => (when.did = did)}
				/>
				<div class="pair">
					<Select
						label={t('surveys.which')}
						value={when.first ? 'first' : 'after'}
						options={(['first', 'after'] as const).map((value) => ({
							value,
							label: t(`surveys.which.${value}`)
						}))}
						onChange={(value) => (when.first = value === 'first')}
					/>
					<NumberSelect
						label={t('surveys.times')}
						value={when.first ? 1 : when.times}
						min={1}
						max={MAX_TIMES}
						disabled={when.first}
						onchange={(n) => (when.times = n)}
					/>
				</div>
				<Select
					label={t('surveys.then')}
					value={when.then}
					options={SURVEY_THEN.map((value) => ({ value, label: t(`surveys.then.${value}`) }))}
					onChange={(then) => (when.then = then)}
				/>
			{:else if s.when.kind === 'page'}
				{@const when = s.when}
				<Combobox
					label={t('surveys.page')}
					value={when.page}
					options={pages}
					onChange={(page) => (when.page = page)}
				/>
				<NumberSelect
					label={t('surveys.seconds')}
					value={when.seconds}
					values={[5, 10, 20, 30, 60, 120, MAX_SECONDS]}
					max={MAX_SECONDS}
					onchange={(n) => (when.seconds = n)}
				/>
			{/if}
			<p class="hint">{t('surveys.rules', { days: SURVEY_GAP_MS / 86_400_000 })}</p>
		{:else if shownTab === 'people'}
			<Select
				label={t('surveys.who')}
				value={s.who}
				options={SURVEY_WHO.map((value) => ({ value, label: t(`surveys.who.${value}`) }))}
				onChange={(who) => (s.who = who)}
			/>
			<div class="pair">
				<Select
					label={t('surveys.device')}
					value={s.device}
					options={SURVEY_DEVICES.map((value) => ({ value, label: t(`surveys.device.${value}`) }))}
					onChange={(device) => (s.device = device)}
				/>
				<Select
					label={t('surveys.share')}
					value={String(s.share)}
					options={SURVEY_SHARES.map((share) => ({
						value: String(share),
						label: t(`surveys.share.of${share}`)
					}))}
					onChange={(share) => (s.share = Number(share))}
				/>
			</div>
			<div class="pair">
				<DateField
					label={t('surveys.from')}
					value={dayOf(s.from)}
					onChange={(day) => day && (s.from = startOfDay(day))}
				/>
				<DateField
					label={t('surveys.lastDay')}
					value={s.until === null ? '' : dayOf(s.until)}
					min={dayOf(s.from)}
					onChange={(day) => (s.until = day ? endOfDay(day) : null)}
				/>
			</div>
			<CountField
				label={t('surveys.stop')}
				value={s.stop}
				max={MAX_ANSWERS}
				needed
				onChange={(stop) => (s.stop = stop ?? 0)}
			/>
			<Toggle
				label={t('surveys.adult', { age: AGES.survey })}
				checked={s.adult}
				onChange={(on) => (s.adult = on)}
			/>
			<Toggle label={t('surveys.back')} checked={s.back} onChange={(on) => (s.back = on)} />
		{:else}
			<TextField
				label={t('surveys.heading')}
				bind:value={s.thanks}
				maxlength={MAX_SURVEY_HEADING}
			/>
			<h2>{t('surveys.everyoneGets')}</h2>
			<GivesList bind:gives={s.gives} kinds={SURVEY_REWARDS} alwaysAfter testid="survey-gives" />
			<CountField
				label={t('surveys.giftPeople')}
				value={s.giftPeople}
				disabled={!s.gives.length}
				onChange={(people) => (s.giftPeople = people)}
			/>
			<p class="hint">{t('surveys.fair')}</p>
		{/if}
	</div>
{/snippet}

<Page crumbs={[{ label: t('surveys.title'), href: resolve('/surveys') }]}>
	{#snippet actions()}
		<span class="see">
			<IconButton icon="show" label={t('surveys.preview')} onclick={() => (previewing = true)} />
		</span>
	{/snippet}
	<AdminGate text={t('surveys.adminsOnly')} {failed} onRetry={() => void start()}>
		<div class="editor" inert={!ready} aria-busy={!ready}>
			<div class="form">
				<Tabs
					bind:value={tab}
					label={title}
					dense
					tabs={(['questions', 'when', 'people', 'thanks'] as const).map((value) => ({
						value,
						label: t(`surveys.tab.${value}`)
					}))}
					{panel}
				/>
				<div class="foot">
					<Button variant="quiet" href={resolve('/surveys')}>{t('common.cancel')}</Button>
					<Button variant="accent" icon="feedback" disabled={busy} onclick={make}
						>{t(editing ? 'surveys.save' : 'surveys.make')}</Button
					>
				</div>
			</div>
			<aside aria-label={t('surveys.preview')}>{@render preview()}</aside>
		</div>
	</AdminGate>
</Page>

<QuestionDialog bind:this={questionDialog} />
<Dialog bind:open={previewing} title={t('surveys.preview')}>{@render preview()}</Dialog>

<style>
	.editor {
		display: grid;
		gap: var(--space-6);
		align-items: start;
	}
	aside {
		display: none;
	}
	.panel,
	.previews {
		display: grid;
		gap: var(--space-4);
		align-content: start;
	}
	.previews {
		max-width: 19rem;
	}
	.panel {
		padding-top: var(--space-4);
	}
	.pair {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--space-3);
		align-items: end;
	}
	.over {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}
	h2 {
		margin: 0 0 var(--space-2);
		color: var(--heading);
		font-size: 1rem;
	}
	.over h2 {
		margin: 0;
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.locked {
		opacity: 0.6;
	}
	.hint {
		margin: 0;
		color: var(--on-surface-muted);
	}
	.add {
		display: inline-flex;
		gap: var(--space-2);
		align-items: center;
		padding: 0 var(--space-3);
		color: var(--heading);
		white-space: nowrap;
	}
	.foot {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		justify-content: end;
		padding-top: var(--space-5);
	}
	@media (min-width: 60rem) {
		.editor {
			grid-template-columns: minmax(0, 1fr) 19rem;
		}
		aside {
			display: block;
		}
		.see {
			display: none;
		}
	}
</style>
