<script lang="ts">
	import { untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { MAX_POST_TEXT, MAX_POST_TITLE } from '#lib/core/forum/forum.ts';
	import type { LiveSurvey } from '#lib/core/surveys/survey.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import { reportOutbox } from '#lib/features/reports/outbox.svelte.ts';
	import { reportDialog } from '#lib/features/reports/report-dialog.svelte.ts';
	import ReportOutboxList from '#lib/features/reports/ReportOutboxList.svelte';
	import { giftWords, offerWords } from '#lib/features/surveys/survey-words.ts';
	import { surveys } from '#lib/features/surveys/surveys.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ItemRow from '#lib/ui/layout/ItemRow.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { keepWords, keptWords } from './feedback-words.ts';
	import { forumList } from './forum-list.svelte.ts';
	import { keepSeen } from './forum-seen.ts';
	import { askOptions, postHref, requestHref } from './forum-text.ts';
	import { RequestDraft, type SentRequest } from './request-draft.svelte.ts';
	import RequestParts from './RequestParts.svelte';

	/**
	 * The Feedback window, from the menu and wherever the app offers it (`reportDialog`): asks for
	 * a fix, a new feature or an answer. It goes to the forum's App requests board, as a post or
	 * kept between its writer and the admins (Trevor, 2026-12-25), and opens from here once sent.
	 */
	let { open = $bindable(false) }: { open?: boolean } = $props();

	const draft = new RequestDraft();
	let sent = $state.raw<SentRequest>();
	let busy = $state(false);
	let form = $state<HTMLElement>();
	/** Opened about something, whose title isn't what someone typed. */
	const about = $derived(!!reportDialog.start.title);

	$effect.pre(() => {
		void reportDialog.opened;
		const { start } = reportDialog;
		untrack(() => {
			draft.begin(start);
			if (!start.title) Object.assign(draft, keptWords());
			sent = undefined;
			busy = false;
		});
	});

	$effect(() => {
		if (!open || about || sent) return;
		const { ask, title, text, contact } = draft;
		keepWords({ ask, title, text, contact });
	});

	/** Sent now, or sent later while the window still shows it waiting. */
	const request = $derived.by(() => {
		if (!sent || 'post' in sent) return undefined;
		if ('request' in sent) return sent.request;
		const { waiting } = sent;
		return reportOutbox.sent.find((each) => each.sendId === waiting)?.id;
	});
	const signedIn = $derived(account.status === 'signed-in');
	const href = $derived(
		sent && 'post' in sent
			? postHref(sent.post)
			: signedIn && request !== undefined
				? requestHref(request)
				: undefined
	);
	const outcome = $derived(
		sent && 'post' in sent
			? 'forum.sentPublic'
			: request === undefined
				? 'reports.waiting'
				: signedIn
					? 'forum.sentPrivate'
					: 'forum.sentOut'
	);

	async function send() {
		if (!draft.ready || busy) return;
		busy = true;
		try {
			sent = await draft.send();
			if (!sent) return;
			// Its first reply is new, whether or not it is opened from here.
			if ('post' in sent) keepSeen({ n: sent.post, replies: 0 });
			if ('request' in sent) keepSeen({ n: sent.request, replies: 0, private: true });
			if (!about) keepWords(undefined);
			if (forumList.data) void forumList.load();
		} catch (e) {
			toast(t('reports.sendFailed'), errorMessage(e));
		} finally {
			busy = false;
		}
	}

	/** A survey they closed before its end waits here, as it was when the window opened. */
	let survey = $state.raw<LiveSurvey>();
	$effect.pre(() => {
		void reportDialog.opened;
		untrack(() => (survey = surveys.clear && !about ? surveys.waiting : undefined));
	});
	function answerSurvey(waiting: LiveSurvey): void {
		open = false;
		surveys.open(waiting);
	}

	/** Enter in a single-line field sends (UI rules). */
	function sendOnEnter(): false {
		void send();
		return false;
	}

	function show(to: string) {
		open = false;
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- postHref and requestHref resolve it
		void goto(to);
	}
</script>

<Dialog
	bind:open
	title={t('shell.feedback')}
	initialFocus={() =>
		form?.querySelector<HTMLElement>('input[type=text], input:not([type])') ?? null}
>
	{#if sent}
		<div class="sent" data-testid="feedback-sent">
			<strong>{draft.title}</strong>
			<span>{t(outcome)}</span>
		</div>
	{:else}
		<div class="form" bind:this={form} data-testid="feedback-form">
			<Select
				label={t('forum.ask')}
				value={draft.ask}
				options={askOptions()}
				onChange={(ask) => (draft.ask = ask)}
			/>
			<TextField
				label={t('forum.postTitle')}
				bind:value={draft.title}
				maxlength={MAX_POST_TITLE}
				oncommit={sendOnEnter}
			/>
			<TextField
				label={t('forum.requestText')}
				bind:value={draft.text}
				multiline
				rows={4}
				maxlength={MAX_POST_TEXT}
			/>
			{#if survey}
				{@const waiting = survey}
				<ul class="survey" data-testid="feedback-survey">
					<ItemRow
						icon="feedback"
						name={survey.questions[0].ask}
						line={surveys.mine(survey.id)?.gift ? giftWords(survey.gives) : offerWords(survey)}
					>
						{#snippet end()}
							<Button onclick={() => answerSurvey(waiting)}
								>{t(surveys.mine(waiting.id)?.gift ? 'surveys.collect' : 'surveys.waiting')}</Button
							>
						{/snippet}
					</ItemRow>
				</ul>
			{/if}
			<RequestParts {draft} onLeave={() => (open = false)} />
			<ReportOutboxList />
		</div>
	{/if}
	{#snippet actions()}
		{#if sent}
			<Button onclick={() => (open = false)}>{t('common.close')}</Button>
			{#if href}
				<Button variant="accent" icon="open" onclick={() => show(href)}
					>{t('forum.openRequest')}</Button
				>
			{/if}
		{:else}
			<ModalActions
				onCancel={() => (open = false)}
				onConfirm={() => void send()}
				disabled={!draft.ready || busy}
				confirmLabel={draft.private ? t('forum.send') : t('forum.post')}
			/>
		{/if}
	{/snippet}
</Dialog>

<style>
	.form {
		display: grid;
		gap: var(--space-3);
	}
	.survey {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.sent {
		display: grid;
		gap: var(--space-2);
		overflow-wrap: anywhere;
	}
	.sent span {
		color: var(--on-surface-muted);
	}
</style>
