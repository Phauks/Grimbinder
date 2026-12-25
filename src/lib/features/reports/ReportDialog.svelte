<script lang="ts">
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import { untrack } from 'svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import { buildInfo } from '#lib/build-info.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { describeBuild } from '#lib/features/about/report-issue.ts';
	import { scrubUrls } from '#lib/features/errors/app-error.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import Collapsible from '#lib/ui/primitives/Collapsible.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { reportDialog } from './report-dialog.svelte.ts';
	import { reportScript, type ReportScript } from './report-script.svelte.ts';
	import { reportGame, type ReportGame } from './report-game.svelte.ts';
	import { reportOutbox } from './outbox.svelte.ts';
	import ReportOutboxList from './ReportOutboxList.svelte';
	import {
		REPORT_KINDS,
		REPORT_LIMITS,
		reportedThing,
		RULE_REPORT_KINDS,
		type ReportKind
	} from '#lib/core/protocol/reports/reports-protocol.ts';
	import { REPORT_RULES, type ReportRule } from '#lib/core/protocol/reports/report-rules.ts';

	// The one Report form (Trevor, 2026-10-17: reports go to our Worker, not GitHub). Nothing
	// leaves the device until Send, and "Metadata" shows everything sent besides the text.

	let { open = $bindable(false) }: { open?: boolean } = $props();

	let kind = $state<ReportKind>('bug');
	/** Which of the Terms' rules was broken, for the kinds that say so. */
	let rule = $state<ReportRule>();
	let title = $state('');
	let body = $state('');
	let contact = $state('');
	let includeDetails = $state(true);
	let sending = $state(false);
	let sentId = $state<number>();
	/** Saved with no connection: the report's send id, until the outbox sends it. */
	let waitingId = $state<string>();
	let page = $state('');
	/** The script on screen when the form opened (Trevor, 2026-10-22), sent unless turned off. */
	let script = $state.raw<ReportScript>();
	let includeScript = $state(true);
	/**
	 * The game open when the form opened (Trevor, 2026-10-30), sent only when turned on: it holds
	 * the players' names and the Storyteller's notes.
	 */
	let game = $state.raw<ReportGame | 'too-large'>();
	let includeGame = $state(false);

	$effect(() => {
		void reportDialog.opened;
		const start = reportDialog.start;
		kind = start.kind ?? 'bug';
		rule = undefined;
		title = start.title ?? '';
		body = start.body ?? '';
		includeDetails = true;
		sending = false;
		sentId = undefined;
		waitingId = undefined;
		page = scrubUrls(location.pathname);
		script = untrack(reportScript);
		includeScript = true;
		game = untrack(reportGame);
		includeGame = false;
	});
	const sendsGame = $derived(typeof game === 'object' && includeGame);

	const details = $derived(reportDialog.start.details);
	const message = $derived(reportDialog.start.message);
	const about = $derived(reportDialog.start.about);
	const needsRule = $derived(RULE_REPORT_KINDS.includes(kind));
	/** Sent now, or sent later while the form still shows it waiting. */
	const shownId = $derived(
		sentId ?? reportOutbox.sent.find((s) => s.sendId === waitingId && s.id !== undefined)?.id
	);
	const build = describeBuild(buildInfo);
	/** Someone asking for a removal is answered, so signed out they leave a way to reach them. */
	const needsContact = $derived(kind === 'removal' && account.status !== 'signed-in');
	const ready = $derived(
		title.trim() !== '' &&
			body.trim() !== '' &&
			(!needsRule || rule !== undefined) &&
			(!needsContact || contact.trim() !== '') &&
			!sending
	);
	const kinds = $derived(
		// A picture is asked about where it was chosen (features/pictures).
		REPORT_KINDS.filter((value) => value !== 'picture').map((value) => ({
			value,
			label: t(`reports.kind.${value}`)
		}))
	);

	const rules = $derived(
		REPORT_RULES.map((value) => ({ value, label: t(`reports.rule.${value}`) }))
	);

	/** Enter in a single-line field sends (UI rules). */
	function sendOnEnter(): false {
		void send();
		return false;
	}

	async function send(event?: Event) {
		event?.preventDefault();
		if (!ready) return;
		sending = true;
		try {
			const result = await reportOutbox.send({
				kind,
				title,
				body,
				...(contact.trim() ? { contact } : {}),
				...(details && includeDetails ? { details } : {}),
				...(message ? { message } : {}),
				...(about ? { about: { ...about } } : {}),
				...(needsRule && rule ? { rule } : {}),
				...(script && includeScript ? { script: script.json, scriptName: script.name } : {}),
				...(typeof game === 'object' && includeGame ? { game: game.json } : {}),
				page,
				build,
				device: navigator.userAgent
			});
			if (result.status === 'sent') sentId = result.id;
			else if (result.status === 'waiting') waitingId = result.sendId;
			else toast(t('reports.sendFailed'), t('reports.sendFailedDetail'));
		} finally {
			sending = false;
		}
	}
</script>

<Dialog bind:open title={t('reports.title')}>
	{#if shownId !== undefined}
		<p class="sent" data-testid="report-sent">{t('reports.sent', { id: shownId })}</p>
	{:else if waitingId !== undefined}
		<p class="sent" data-testid="report-waiting">{t('reports.waiting')}</p>
	{:else}
		<form class="form" onsubmit={send} data-testid="report-form">
			<Select label={t('reports.kind')} value={kind} options={kinds} onChange={(v) => (kind = v)} />
			<!-- Always there, so nothing moves when another kind is chosen. -->
			<Select
				label={t('reports.rule')}
				value={needsRule ? rule : undefined}
				options={rules}
				placeholder={t(needsRule ? 'reports.rule.choose' : 'common.none')}
				disabled={!needsRule}
				onChange={(v) => (rule = v)}
			/>
			<TextField
				label={t('reports.summary')}
				bind:value={title}
				maxlength={REPORT_LIMITS.title}
				required
				oncommit={sendOnEnter}
			/>
			<TextField
				label={t('reports.body')}
				bind:value={body}
				multiline
				rows={5}
				maxlength={REPORT_LIMITS.body}
				required
			/>
			<TextField
				label={t(needsContact ? 'reports.contactNeeded' : 'reports.contact')}
				bind:value={contact}
				required={needsContact}
				maxlength={REPORT_LIMITS.contact}
				oncommit={sendOnEnter}
			/>
			{#if script}
				<Toggle
					label={t('reports.includeScript')}
					checked={includeScript}
					onChange={(v) => (includeScript = v)}
				/>
			{/if}
			{#if game}
				<Toggle
					label={t(game === 'too-large' ? 'reports.gameTooLarge' : 'reports.includeGame')}
					checked={sendsGame}
					disabled={game === 'too-large'}
					onChange={(v) => (includeGame = v)}
				/>
			{/if}
			{#if details}
				<Toggle
					label={t('reports.includeDetails')}
					checked={includeDetails}
					onChange={(v) => (includeDetails = v)}
				/>
			{/if}
			<Collapsible title={t('reports.metadata')} level={3}>
				<dl class="sent-with">
					<dt>{t('reports.page')}</dt>
					<dd>{page}</dd>
					<dt>{t('reports.build')}</dt>
					<dd>{build}</dd>
					<dt>{t('reports.device')}</dt>
					<dd>{navigator.userAgent}</dd>
					{#if message}
						{@const thing = reportedThing(message)}
						{#if thing === 'poll'}
							<dt>{t('reports.poll')}</dt>
							<dd>{t('reports.pollSent')}</dd>
						{:else if thing === 'recording'}
							<dt>{t('reports.recording')}</dt>
							<dd>{t('reports.recordingSent')}</dd>
						{:else if thing === 'stream'}
							<dt>{t('stream.mark')}</dt>
							<dd>{t('reports.streamSent')}</dd>
						{:else if thing === 'post'}
							<dt>{t('reports.post')}</dt>
							<dd>{t('reports.postSent')}</dd>
						{:else if thing === 'channel'}
							<dt>{t('reports.channel')}</dt>
							<dd>{t('reports.channelSent')}</dd>
						{:else}
							<dt>{t('reports.message')}</dt>
							<dd>{t('reports.messageSent')}</dd>
						{/if}
					{/if}
					{#if about}
						<dt>{t('reports.about')}</dt>
						<dd>{t(`reports.about.sent.${about.kind}`)}</dd>
					{/if}
					{#if script}
						<dt>{t('reports.script')}</dt>
						<dd class:excluded={!includeScript} data-testid="report-script">
							{script.name || t('common.none')}
						</dd>
					{/if}
					{#if typeof game === 'object'}
						<dt>{t('reports.game')}</dt>
						<dd class:excluded={!includeGame} data-testid="report-game">
							{game.name || t('reports.game')}
						</dd>
					{/if}
				</dl>
				{#if details}
					<!-- It scrolls, so the arrow keys need a way in. -->
					<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
					<pre
						class="details"
						{@attach moreGlow}
						class:excluded={!includeDetails}
						tabindex="0">{details}</pre>
				{/if}
			</Collapsible>
			<ReportOutboxList />
		</form>
	{/if}
	{#snippet actions()}
		{#if shownId !== undefined || waitingId !== undefined}
			<Button onclick={() => (open = false)}>{t('common.close')}</Button>
		{:else}
			<ModalActions onCancel={() => (open = false)} onConfirm={() => send()} disabled={!ready} />
		{/if}
	{/snippet}
</Dialog>

<style>
	.form {
		display: grid;
		gap: var(--space-3);
	}
	.sent {
		margin: 0;
	}
	.sent-with {
		display: grid;
		grid-template-columns: max-content 1fr;
		gap: var(--space-1) var(--space-3);
		margin: 0;
		font-size: 0.8rem;
	}
	.sent-with dt {
		color: var(--on-surface-muted);
	}
	.sent-with dd {
		margin: 0;
		overflow-wrap: anywhere;
	}
	.details {
		max-height: 30vh;
		margin: var(--space-2) 0 0;
		overflow: auto;
		font-size: 0.75rem;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
	.details.excluded,
	.sent-with .excluded {
		opacity: 0.4;
		text-decoration: line-through;
	}
</style>
