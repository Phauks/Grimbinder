<script lang="ts">
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import { untrack } from 'svelte';
	import { locale, t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { account } from '#lib/features/account/account.svelte.ts';
	import LoadFailed from '#lib/features/account/LoadFailed.svelte';
	import SignInNeeded from '#lib/features/account/SignInNeeded.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import Tabs from '#lib/ui/primitives/Tabs.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import DataTable from '#lib/ui/table/DataTable.svelte';
	import type { DataColumn } from '#lib/ui/table/data-column.ts';
	import { applyFilters, type ColumnFilter } from '#lib/ui/table/column-filter.ts';
	import type { MessageKey } from '#lib/i18n/catalog.ts';
	import { copyText } from '#lib/ui/clipboard.ts';
	import JsonDialog from '#lib/ui/builder/JsonDialog.svelte';
	import { downloadFile, fileNameFor } from '#lib/ui/download.ts';
	import {
		reportMarkdown,
		reportFileName,
		reportsFileName,
		reportsMarkdown,
		type ExportedReport
	} from './report-export.ts';
	import { resolve } from '$app/paths';
	import { isItemId } from '#lib/core/workshop/workshop.ts';
	import { deleteReport, fetchReportScript, listReports, setReportStatus } from './reports-api.ts';
	import { downloadSentGame, openSentGame, sentScript } from './report-files.ts';
	import { byDue, reportDue } from '#lib/core/protocol/reports/report-rules.ts';
	import AccountUsageDialog from '#lib/features/admin/AccountUsageDialog.svelte';
	import SignsPanel from '#lib/features/admin/SignsPanel.svelte';
	import { loadSigns } from '#lib/features/admin/account-usage-api.ts';
	import type { SignRow } from '#lib/core/protocol/admin/usage-protocol.ts';
	import { goto } from '$app/navigation';
	import ActSheet from '#lib/features/admin/ActSheet.svelte';
	import ReportAbout from './ReportAbout.svelte';
	import ReportActions from './ReportActions.svelte';
	import ModeratorGate from './ModeratorGate.svelte';
	import PictureByLink from './PictureByLink.svelte';
	import ReportPicture from './ReportPicture.svelte';
	import ReportDue from './ReportDue.svelte';
	import { reportSubject } from './report-subject.ts';
	import { adminStatus } from '#lib/features/admin/admin-status.svelte.ts';
	import {
		isClosedStatus,
		REPORT_STATUSES,
		RULE_REPORT_KINDS,
		type Report,
		type ReportStatus
	} from '#lib/core/protocol/reports/reports-protocol.ts';

	// Reports of harm, security problems and Workshop items, at /reports. Admin accounts triage
	// them (Trevor, 2026-10-18; no admin key since 2026-10-22), and any other signed-in account
	// reads its own; a moderator also answers most kinds, by the rows under each (Trevor,
	// 2026-12-27). The Worker decides what each may see. What is asked of the app itself is on
	// the forum's App requests board (Trevor, 2026-12-25).

	/**
	 * How this device reads reports: still checking, signed out, a signed-in account that only
	 * reads, a moderator's, or an admin account.
	 */
	let access = $state<'checking' | 'none' | 'reader' | 'moderator' | 'account'>('checking');
	const allowed = $derived(access === 'account');
	const moderating = $derived(access === 'moderator');
	/** A moderator keeps no copies of what people reported. */
	const reading = $derived(allowed || access === 'reader');
	const listing = $derived(reading || moderating);
	/** Any account may read the list, so whoever is signed in gets the page while it loads. */
	const signedIn = $derived(
		account.status === 'signed-in' || (account.status === 'checking' && account.adminHere)
	);
	/** The list didn't come, and there is none to show. */
	let failed = $state(false);
	let reports = $state<Report[]>();
	let openId = $state<number>();
	let dialogOpen = $state(false);
	let confirmDelete = $state(false);
	/** Hiding a picture by its link. */
	let linking = $state(false);
	let sheet = $state<ReturnType<typeof ActSheet>>();
	/** The open report's script, fetched when asked for: the list leaves scripts out. */
	let scriptJson = $state.raw<unknown[]>();
	let scriptOpen = $state(false);

	const current = $derived(reports?.find((r) => r.id === openId));
	/** It asks about a picture nobody has decided about, which must come first. */
	const undecided = $derived(current?.kind === 'picture' && !isClosedStatus(current.status));
	const time = $derived(
		new Intl.DateTimeFormat(locale.current, { dateStyle: 'medium', timeStyle: 'short' })
	);
	const day = $derived(new Intl.DateTimeFormat(locale.current, { dateStyle: 'short' }));
	const statusOptions = $derived(
		REPORT_STATUSES.map((value) => ({ value, label: t(`reports.status.${value}`) }))
	);

	/** The open report is one a moderator answers, not their own. */
	const moderates = $derived(moderating && !!current && !current.mine);
	/** What the open report was sent with is kept from readers other than its sender. */
	const hidden = $derived(!allowed && !current?.mine);

	/** Who sent it: their username, or why there is none. A moderator is never told. */
	function reporter(report: Report): string {
		if (moderating && !report.mine) return t('reports.hidden');
		if (report.reporter) return report.reporter;
		return report.fromAccount ? t('reports.noUsername') : t('reports.signedOut');
	}

	type Column = 'id' | 'title' | 'kind' | 'about' | 'due' | 'reporter' | 'status' | 'sent';
	const sent = $derived<DataColumn<Column, Report>>({
		id: 'sent',
		flush: true,
		label: t('reports.sentAt'),
		width: 'minmax(5.5rem, 12fr)',
		wide: true,
		value: (r) => r.createdAt
	});
	const columns = $derived<DataColumn<Column, Report>[]>([
		{
			id: 'title',
			flush: true,
			label: t('reports.summary'),
			rowHeader: true,
			width: 'minmax(8rem, 37fr)',
			value: (r) => r.title
		},
		{
			id: 'id',
			flush: true,
			label: '#',
			width: 'minmax(3.5rem, 6fr)',
			wider: true,
			value: (r) => r.id
		},
		{
			id: 'kind',
			flush: true,
			label: t('reports.kind'),
			width: 'minmax(5rem, 14fr)',
			secondLine: true,
			value: (r) => t(`reports.kind.${r.kind}`)
		},
		{
			id: 'reporter',
			flush: true,
			label: t('reports.reporter'),
			width: 'minmax(5.5rem, 17fr)',
			wide: true,
			value: reporter
		},
		{
			id: 'status',
			flush: true,
			label: t('reports.status'),
			width: 'minmax(5.5rem, 12fr)',
			secondLine: true,
			value: (r) => t(`reports.status.${r.status}`)
		},
		sent
	]);

	/** Open ones say what each is about and how long is left, in place of its kind and status. */
	const openColumns = $derived<DataColumn<Column, Report>[]>([
		{
			id: 'title',
			flush: true,
			label: t('reports.summary'),
			rowHeader: true,
			width: 'minmax(8rem, 37fr)',
			value: (r) => r.title
		},
		{
			id: 'about',
			flush: true,
			label: t('reports.about'),
			width: 'minmax(6rem, 27fr)',
			secondLine: true,
			value: reportSubject
		},
		{
			id: 'due',
			flush: true,
			label: t('reports.due'),
			width: 'minmax(7rem, 14fr)',
			secondLine: true,
			value: (r) => t(reportDue(r) === undefined ? 'reports.due.none' : 'reports.due')
		},
		{
			id: 'reporter',
			flush: true,
			label: t('reports.reporter'),
			width: 'minmax(6rem, 15fr)',
			wider: true,
			value: reporter
		},
		sent
	]);

	// Done and Won't fix ones are under Closed (Trevor, 2026-11-16), not among those to work on.
	// What stands out in what people use is between them, for admins (Trevor, 2026-12-27).
	type Tab = 'open' | 'look' | 'closed';
	const TABS = $derived<readonly Tab[]>(allowed ? ['open', 'look', 'closed'] : ['open', 'closed']);
	let tab = $state<Tab>('open');
	/** Undefined until they are read. */
	let signs = $state.raw<SignRow[]>();
	let using = $state.raw<{ account: string; name: string; month: string }>();
	async function readSigns() {
		try {
			signs = await loadSigns();
		} catch {
			toast(t('account.sign.loadFailed'), t('reports.sendFailedDetail'));
		}
	}
	const tabOf = (report: Report): Tab => (isClosedStatus(report.status) ? 'closed' : 'open');
	const inTab = (which: Tab) => (reports ?? []).filter((r) => tabOf(r) === which);
	const listed = $derived(tab === 'open' ? byDue(inTab(tab)) : inTab(tab));
	const tabs = $derived(
		TABS.map((value) => ({
			value,
			label: t(`reports.tab.${value}`),
			count: value === 'look' ? (signs?.length ?? 0) : inTab(value).length,
			warn: value !== 'closed'
		}))
	);
	/** Each tab keeps its own filters, as their columns differ. */
	let filters = $state<Record<Tab, Partial<Record<Column, ColumnFilter>>>>({
		open: {},
		look: {},
		closed: {}
	});
	const tabColumns = $derived(
		(tab === 'open' ? openColumns : columns).filter(({ id }) => !moderating || id !== 'reporter')
	);

	/** The rows the table shows after its filters: what Copy and Download take. */
	const shown = $derived(
		applyFilters(listed, filters[tab], (r, id) => tabColumns.find((c) => c.id === id)?.value?.(r))
	);

	const label = (key: MessageKey) => (t as (key: MessageKey) => string)(key);

	/** A report with what an export needs: who sent it and, when it has one, its script. */
	async function exported(report: Report): Promise<ExportedReport> {
		const script =
			report.hasScript && !(!allowed && !report.mine)
				? await fetchReportScript(report.id).catch(() => undefined)
				: undefined;
		return { report, reporter: reporter(report), ...(script ? { script } : {}) };
	}

	const copyFailed = [t('errors.copyFailed'), t('errors.copyFailedDetail')] as const;

	// Each report as Markdown to hand off (Trevor, 2026-10-27), with what it was sent with.
	async function copyReport(report: Report) {
		await copyText(reportMarkdown(await exported(report), label), {
			copied: [t('errors.copied'), t('reports.copiedDetail')],
			failed: copyFailed
		});
	}

	async function exportShown(): Promise<string> {
		const all = await Promise.all(shown.map(exported));
		return reportsMarkdown(all, label, Date.now());
	}

	async function copyShown() {
		const count = shown.length;
		await copyText(await exportShown(), {
			copied: [t('errors.copied'), t('reports.copiedAllDetail', { count })],
			failed: copyFailed
		});
	}

	/** One report as its own file (Trevor, 2026-10-27), beside its Copy. */
	async function downloadReport(report: Report) {
		downloadFile(
			reportFileName(report.id),
			`${reportMarkdown(await exported(report), label)}\n`,
			'text/markdown'
		);
	}

	async function downloadShown() {
		downloadFile(reportsFileName(Date.now()), await exportShown(), 'text/markdown');
	}

	// Read again once a new admin or moderator has agreed to the rules, as no report came before; and
	// only then, since a second answer could put back what was changed in the meantime.
	const waits = $derived(account.waits);
	$effect(() => {
		if (signedIn && !waits) untrack(() => void load().then(start));
	});

	/** The link in an email opens its report. */
	function start() {
		const linked = reports?.find((r) => String(r.id) === location.hash.slice(1));
		if (!linked) return;
		tab = tabOf(linked);
		show(linked);
	}

	function show(report: Report) {
		openId = report.id;
		dialogOpen = true;
	}

	/** The report made for a picture opened by its link, once the list has it. */
	async function showNew(id: number) {
		recount();
		await load();
		const made = reports?.find((r) => r.id === id);
		if (!made) return;
		tab = tabOf(made);
		show(made);
	}

	/** The count on the menu's Reports row, after one is closed or deleted here. */
	const recount = () => void adminStatus.refresh().catch(() => undefined);

	function acted() {
		recount();
		void load();
	}

	async function load() {
		try {
			const list = await listReports();
			reports = list?.reports;
			failed = false;
			access =
				list === undefined
					? 'none'
					: list.admin
						? 'account'
						: list.moderator
							? 'moderator'
							: 'reader';
			if (allowed) void readSigns();
			// Everyone starts on every report, with no filter on (Trevor, 2026-10-27).
		} catch {
			if (reports) toast(t('reports.loadFailed'), t('reports.sendFailedDetail'));
			else failed = true;
		}
	}

	async function changeStatus(report: Report, status: ReportStatus) {
		const before = report.status;
		report.status = status;
		try {
			await setReportStatus(report.id, status);
			recount();
		} catch {
			report.status = before;
			toast(t('reports.loadFailed'), t('reports.sendFailedDetail'));
		}
	}

	async function openScript(report: Report) {
		scriptJson = await sentScript(report.id);
		scriptOpen = scriptJson !== undefined;
	}

	async function remove(report: Report) {
		try {
			await deleteReport(report.id);
			reports = reports?.filter((r) => r.id !== report.id);
			dialogOpen = false;
			recount();
		} catch {
			toast(t('reports.loadFailed'), t('reports.sendFailedDetail'));
		}
	}

	/** The Workshop item a report was sent from, when its page was one. */
	function reportedItem(page: string | undefined): string | undefined {
		const id = /^\/workshop\/([a-z0-9]+)$/.exec(page ?? '')?.[1];
		return isItemId(id) ? id : undefined;
	}
</script>

<!-- Refresh is always there, disabled until it applies, so nothing moves when the list appears.
     Who is an admin is set in Cloudflare and nothing to manage here; the Reporter column filters
     to yourself (Trevor, 2026-10-22). -->
<Page
	more={allowed
		? [
				{
					value: 'picture',
					label: t('pictures.byLink'),
					icon: 'hide',
					onSelect: () => (linking = true)
				}
			]
		: undefined}
>
	{#snippet actions()}
		<IconButton
			icon="copy"
			label={t('reports.copyShown')}
			short={t('reports.copy')}
			disabled={!reading || shown.length === 0}
			onclick={copyShown}
		/>
		<IconButton
			icon="download"
			label={t('reports.download')}
			short={t('downloads.download')}
			disabled={!reading || shown.length === 0}
			onclick={downloadShown}
		/>
		<IconButton
			icon="refresh"
			label={t('errors.diag.refresh')}
			disabled={!listing}
			onclick={load}
		/>
	{/snippet}
	{#if failed || account.status === 'offline'}
		<LoadFailed onRetry={() => void (signedIn ? load() : account.refresh())} />
	{:else if !signedIn && account.status === 'checking'}
		<p class="none" aria-busy="true">{t('reports.checking')}</p>
	{:else if access === 'none' || !signedIn}
		<!-- Signed out: reports are read with an account. -->
		<SignInNeeded reason={t('reports.needsAccount')} />
	{:else}
		<ModeratorGate>
			<Tabs bind:value={tab} {tabs} label={t('reports.tabs')}>
				{#snippet panel(shownTab)}
					<!-- One table at a time: a tab seen before keeps its panel, which would list the
				     other tab's rows. -->
					{#if shownTab === 'look'}
						<SignsPanel
							{signs}
							onPick={({ account, name, month }) =>
								(using = { account, name: name ?? t('reports.noUsername'), month })}
						/>
					{:else if shownTab === tab}
						<DataTable
							label={t('reports.inbox')}
							columns={tabColumns}
							rows={listed}
							key={(r) => String(r.id)}
							bind:columnFilters={filters[shownTab]}
							narrow="hide"
							fit="container"
							hideKey={shownTab === 'open' ? 'reports-safety' : 'reports'}
							pageSize={50}
							none={reports
								? { icon: 'report', text: t('none.reports') }
								: { text: t('account.loading') }}
							testid="reports"
						>
							{#snippet cell(report, column)}
								<!-- Every cell opens the same report, so a tap anywhere on the row does; only the
						     title is in the tab order. -->
								<button
									type="button"
									class="open"
									tabindex={column.id === 'title' ? undefined : -1}
									onclick={() => show(report)}
								>
									{#if column.id === 'id'}
										#{report.id}
									{:else if column.id === 'title'}
										{report.title}
									{:else if column.id === 'kind'}
										{t(`reports.kind.${report.kind}`)}
									{:else if column.id === 'about'}
										{reportSubject(report) || t('common.none')}
									{:else if column.id === 'due'}
										<ReportDue {report} />
									{:else if column.id === 'reporter'}
										{reporter(report)}
									{:else if column.id === 'status'}
										{t(`reports.status.${report.status}`)}
									{:else}
										{day.format(report.createdAt)}
									{/if}
								</button>
							{/snippet}
						</DataTable>
					{/if}
				{/snippet}
			</Tabs>
		</ModeratorGate>
	{/if}
</Page>

<AccountUsageDialog
	bind:picked={using}
	onAccount={(id) => void goto(resolve(`/accounts#${id}`))}
	onCleared={() => void readSigns()}
/>
<PictureByLink bind:open={linking} onopened={(id) => void showNew(id)} />

<Dialog
	bind:open={() => dialogOpen && !!current, (is) => (dialogOpen = is)}
	title={current ? `#${current.id} ${current.title}` : ''}
	description={current &&
		[t(`reports.kind.${current.kind}`), ...(current.forAdmins ? [t('reports.sentOn')] : [])].join(
			' · '
		)}
	size="full"
>
	{#if current}
		<div class="report">
			<p class="body">{current.body}</p>
			{#if (allowed || moderates) && (current.about || current.message)}
				<ReportAbout report={current} moderator={moderates} />
			{/if}
			{#if allowed && current.kind === 'picture'}
				<ReportPicture report={current} onDecided={acted} />
			{/if}
			{#if (allowed || moderates) && RULE_REPORT_KINDS.includes(current.kind)}
				<ReportActions
					report={current}
					moderator={moderates}
					onAsk={(asked) => sheet?.ask(asked, current.rule)}
				/>
			{/if}
			<!-- Only admins change it; others see it in the same place, disabled. The decision about a
			     picture closes its report. -->
			<Select
				label={t('reports.status')}
				value={current.status}
				options={statusOptions}
				disabled={!allowed || current.kind === 'picture'}
				onChange={(v) => changeStatus(current, v)}
			/>
			<dl>
				<dt>{t('reports.rule')}</dt>
				<dd>{current.rule ? t(`reports.rule.${current.rule}`) : t('common.none')}</dd>
				<dt>{t('reports.sentAt')}</dt>
				<dd>{time.format(current.createdAt)}</dd>
				<!-- A moderator reads nothing of who sent it, or what it was sent with. -->
				{#if !moderates}
					<dt>{t('reports.reporter')}</dt>
					<dd>{reporter(current)}</dd>
					<dt>{t('reports.contactNeeded')}</dt>
					<dd>{hidden ? t('reports.hidden') : (current.contact ?? t('common.none'))}</dd>
					<dt>{t('reports.page')}</dt>
					<dd>
						{#if hidden}
							{t('reports.hidden')}
						{:else if reportedItem(current.page)}
							<!-- A reported Workshop item opens its page, where admins hide or take it down. -->
							<a
								class="link"
								href={resolve('/workshop/[id]', { id: reportedItem(current.page) ?? '' })}
								>{current.page}</a
							>
						{:else}
							{current.page ?? t('common.none')}
						{/if}
					</dd>
					<dt>{t('reports.build')}</dt>
					<dd>{hidden ? t('reports.hidden') : (current.build ?? t('common.none'))}</dd>
					<dt>{t('reports.device')}</dt>
					<dd>{hidden ? t('reports.hidden') : (current.device ?? t('common.none'))}</dd>
					<!-- The script it was sent from (Trevor, 2026-10-22), opened as its JSON. -->
					<dt>{t('reports.script')}</dt>
					<dd>
						{#if hidden}
							{t('reports.hidden')}
						{:else if current.hasScript}
							<Button variant="quiet" icon="script" onclick={() => openScript(current)}>
								{current.scriptName || t('reports.script')}
							</Button>
						{:else}<NoneState inline />
						{/if}
					</dd>
					<!-- The game it was sent from (Trevor, 2026-10-30): opened here to step through. -->
					<dt>{t('reports.game')}</dt>
					<dd>
						{#if hidden}
							{t('reports.hidden')}
						{:else if current.hasGame}
							<div class="game" data-testid="report-game-actions">
								<Button
									variant="quiet"
									icon="grimoire"
									onclick={() => void openSentGame(current.id)}
								>
									{t('reports.openGame')}
								</Button>
								<Button
									variant="quiet"
									icon="download"
									onclick={() => void downloadSentGame(current.id)}
								>
									{t('reports.downloadGame')}
								</Button>
							</div>
						{:else}<NoneState inline />
						{/if}
					</dd>
				{/if}
			</dl>
			{#if current.details}
				<h3>{t('reports.details')}</h3>
				<pre {@attach moreGlow}>{current.details}</pre>
			{/if}
		</div>
	{/if}
	{#snippet headActions()}
		<!-- A moderator keeps no copy and deletes no report. -->
		{#if !moderates}
			<IconButton
				icon="copy"
				label={t('reports.copy')}
				disabled={!current}
				onclick={() => current && copyReport(current)}
			/>
			<IconButton
				icon="download"
				label={t('reports.downloadOne')}
				disabled={!current}
				onclick={() => current && downloadReport(current)}
			/>
			<DeleteButton
				label={t('reports.delete')}
				disabled={!allowed || undecided}
				onclick={() => (confirmDelete = true)}
			/>
		{/if}
	{/snippet}
</Dialog>

{#if scriptJson}
	<JsonDialog
		bind:open={scriptOpen}
		title={current?.scriptName || t('reports.script')}
		json={scriptJson}
		fileName={fileNameFor(current?.scriptName ?? '', 'script')}
		downloadLabel={t('script-builder.download')}
	/>
{/if}

<ActSheet bind:this={sheet} moderator={moderating} onDone={acted} />
<ConfirmDialog
	bind:open={confirmDelete}
	title={current ? t('reports.deleteTitle', { id: current.id }) : ''}
	danger
	onConfirm={() => current && remove(current)}
/>

<style>
	.open {
		width: 100%;
		height: 100%;
		min-height: var(--tap-target);
		padding: var(--row-pad) 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		text-align: start;
		overflow-wrap: anywhere;
		cursor: pointer;
	}
	:global([data-testid='reports'] tr:has(.open:hover)) {
		background: var(--surface-hover);
	}
	.none {
		padding: var(--space-2);
		color: var(--on-surface-muted);
	}
	.report {
		display: grid;
		gap: var(--space-3);
	}
	.body {
		margin: 0;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
	dl {
		display: grid;
		grid-template-columns: max-content 1fr;
		align-items: center;
		gap: var(--space-1) var(--space-3);
		margin: 0;
		font-size: 0.85rem;
	}
	dt {
		color: var(--on-surface-muted);
	}
	dd {
		margin: 0;
		overflow-wrap: anywhere;
	}
	.game {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1);
	}
	h3 {
		margin: 0;
		font-size: 1rem;
	}
	pre {
		margin: 0;
		overflow: auto;
		font-size: 0.75rem;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
</style>
