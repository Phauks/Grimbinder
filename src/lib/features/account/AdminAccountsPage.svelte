<script lang="ts">
	import { untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import ActSheet, { type Asked } from '#lib/features/admin/ActSheet.svelte';
	import {
		doneWords,
		givenWords,
		nameWords,
		reasonWords,
		untilWords,
		whyWords
	} from '#lib/features/admin/act-words.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import { planWord } from '#lib/features/plans/plan-names.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
	import ItemRow from '#lib/ui/layout/ItemRow.svelte';
	import { adminAccess } from './admin-access.svelte.ts';
	import AdminGate from './AdminGate.svelte';
	import Tabs from '#lib/ui/primitives/Tabs.svelte';
	import GiveProSheet from './GiveProSheet.svelte';
	import GivenProPanel from './GivenProPanel.svelte';
	import AccountUsageDialog from '#lib/features/admin/AccountUsageDialog.svelte';
	import AccountUsagePanel from '#lib/features/admin/AccountUsagePanel.svelte';
	import { loadUsage } from '#lib/features/admin/account-usage-api.ts';
	import { roomsWords, usd } from '#lib/features/admin/usage-words.ts';
	import { costOf } from '#lib/core/protocol/admin/usage-costs.ts';
	import type { UsageList } from '#lib/core/protocol/admin/usage-protocol.ts';
	import { givenGroups } from '#lib/core/payments/given-plan.ts';
	import { isAdminRole } from '#lib/core/protocol/admin/team-protocol.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import DataTable, { type DataSort } from '#lib/ui/table/DataTable.svelte';
	import type { DataColumn } from '#lib/ui/table/data-column.ts';
	import type { ColumnFilter } from '#lib/ui/table/column-filter.ts';
	import { listAccounts, loadRecord, signAccountOut } from './admin-accounts-api.ts';
	import {
		firstAdminAccountDirection,
		orderAdminAccounts,
		type AccountRecord,
		type AdminAccount,
		type AdminAccountColumn as Column
	} from '#lib/core/protocol/account/admin-accounts-protocol.ts';

	// Accounts, at /accounts (plan S27, Trevor 2026-10-30): every account; tapping one opens its
	// details, where an admin acts on it. The Worker decides who may. A table like Live games
	// (Trevor, 2026-11-12), the most recently used first.

	const access = $derived(adminAccess.current);
	/** The list didn't come, and there is none to show. */
	let failed = $state(false);
	/** Undefined until the list arrives, so "None" never shows while it loads. */
	let accounts = $state<AdminAccount[]>();
	let columnFilters = $state<Partial<Record<Column, ColumnFilter>>>({});
	let sort = $state<DataSort<Column>>({ column: 'lastUsed', direction: 'descending' });
	let shown = $state<AdminAccount>();
	let detailsOpen = $state(false);
	let busy = $state(false);
	/** What it was reported for and what admins did about it; undefined until it is read. */
	let record = $state.raw<AccountRecord>();
	let listing = $state<'reports' | 'acts'>();
	let sheet = $state<ReturnType<typeof ActSheet>>();
	let confirmOpen = $state(false);

	let tab = $state<'all' | 'usage' | 'given'>('all');
	/** This month's, read when the first account opens. */
	let usage = $state.raw<UsageList>();
	let usageOf = $state.raw<{ account: string; name: string; month: string }>();
	const used = $derived(
		usage && (usage.rows.find(({ account }) => account === shown?.id)?.numbers ?? {})
	);
	let giveSheet = $state<ReturnType<typeof GiveProSheet>>();
	const reasons = $derived(givenGroups(accounts ?? []).map(({ reason }) => reason));

	const none = t('common.none');
	const nameOf = (account: AdminAccount) => account.username ?? t('reports.noUsername');
	const roleWord = ({ role }: AdminAccount) => (role ? t(`team.role.${role}`) : none);
	const date = (ms: number | undefined) => (ms === undefined ? none : intl.date(ms));
	const rows = $derived(orderAdminAccounts(accounts ?? [], sort.column, sort.direction));

	const columns = $derived<DataColumn<Column, AdminAccount>[]>([
		{
			id: 'email',
			flush: true,
			label: t('account.you.email'),
			rowHeader: true,
			width: 'minmax(9rem, 3fr)',
			sortable: true,
			filterKind: 'text',
			// Its filter finds an account by its id as well, as support is asked by id.
			value: (a) => [a.email, a.id]
		},
		{
			id: 'username',
			flush: true,
			label: t('account.you.username'),
			width: 'minmax(6rem, 1.5fr)',
			sortable: true,
			secondLine: true,
			filterKind: 'text',
			// Its filter finds the name it shows on the Credits page as well.
			value: (a) => [a.username, a.creditsName].filter((name) => name != null)
		},
		{
			id: 'role',
			flush: true,
			label: t('account.you.role'),
			wider: true,
			width: '6.5rem',
			wide: true,
			sortable: true,
			value: roleWord
		},
		{
			id: 'plan',
			flush: true,
			label: t('account.you.plan'),
			wider: true,
			width: '7rem',
			wide: true,
			sortable: true,
			value: (a) => planWord(a.pro)
		},
		{
			id: 'devices',
			align: 'end',
			flush: true,
			label: t('account.admin.devicesColumn'),
			width: '4.5rem',
			wide: true,
			sortable: true,
			value: (a) => a.devices
		},
		{
			id: 'lastUsed',
			flush: true,
			label: t('account.admin.lastUsed'),
			width: '6.5rem',
			sortable: true,
			secondLine: true,
			value: (a) => a.lastSeenAt
		},
		{
			id: 'since',
			flush: true,
			label: t('account.you.since'),
			wider: true,
			width: '6rem',
			wide: true,
			sortable: true,
			value: (a) => a.createdAt
		}
	]);

	function onSort(column: Column) {
		sort =
			sort.column === column
				? { column, direction: sort.direction === 'ascending' ? 'descending' : 'ascending' }
				: { column, direction: firstAdminAccountDirection(column) };
	}

	async function load() {
		try {
			accounts = await listAccounts();
			failed = false;
		} catch {
			if (!(await adminAccess.stillAdmin())) return;
			if (!accounts) failed = true;
			else toast(t('account.admin.listFailed'), t('reports.sendFailedDetail'));
		}
	}

	$effect(() => {
		if (access === 'open') untrack(() => void load().then(openLinked));
	});

	/** `/accounts#<id>`, from a report about the account, opens it. */
	function openLinked() {
		const linked = accounts?.find((a) => a.id === location.hash.slice(1));
		if (linked) open(linked);
	}

	/** The list again, the open account with it. */
	async function refresh() {
		await load();
		if (shown) shown = accounts?.find((a) => a.id === shown?.id);
	}

	function open(account: AdminAccount) {
		shown = account;
		record = undefined;
		detailsOpen = true;
		void readRecord(account.id);
		// The row stays without numbers when they can't be read; its dialog says so.
		if (!usage)
			void loadUsage()
				.then((list) => (usage = list))
				.catch(() => {});
	}

	/** Runs once an admin did something about the open account: it, and what was done, as they are now. */
	function done() {
		void refresh().then(() => shown && readRecord(shown.id));
	}

	async function readRecord(id: string) {
		record = await loadRecord(id).catch(() => undefined);
	}

	const ask = (action: Asked['action']) =>
		shown && sheet?.ask({ action, account: shown.id, name: shown.username ?? shown.email });

	async function signOut() {
		const target = shown;
		if (!target) return;
		busy = true;
		try {
			await signAccountOut(target.id);
			await refresh();
		} catch {
			toast(t('account.admin.actionFailed'), t('reports.sendFailedDetail'));
		} finally {
			busy = false;
		}
	}

	/** A player group's license is taken back from the group, in Given Pro. */
	const ownGiven = $derived(
		shown?.given?.group || shown?.given?.from !== undefined ? undefined : shown?.given
	);
	const givenAct = () =>
		ownGiven ? ask('take-pro') : shown && giveSheet?.ask({ people: [shown.id] });

	/** Until an admin keeps it, there is nothing else to do about a deleted account. */
	const closed = $derived(!!shown?.closing);
	/** What can be done about the open account; `off`: there is nothing to do it to. */
	const actions = $derived<
		{
			action: Exclude<Asked['action'], 'lift' | 'take-pro' | 'keep-account' | 'keep-group'>;
			icon: IconSlot;
			off?: boolean;
		}[]
	>([
		{ action: 'suspend', icon: 'block', off: isAdminRole(shown?.role) || closed },
		{ action: 'clear-profile', icon: 'profile', off: !shown?.hasProfile || closed },
		{ action: 'remove-username', icon: 'remove', off: !shown?.username || closed },
		{ action: 'delete-account', icon: 'remove', off: isAdminRole(shown?.role) || closed }
	]);
	const newest = (at: number | undefined) =>
		at === undefined ? none : t('account.admin.newest', { date: intl.date(at) });
</script>

{#snippet everyone()}
	<DataTable
		label={t('account.admin.title')}
		{columns}
		{rows}
		key={(account) => account.id}
		{sort}
		{onSort}
		bind:columnFilters
		narrow="hide"
		fit="container"
		hideKey="admin-accounts"
		pageSize={50}
		none={accounts
			? { icon: 'accounts', text: t('none.accounts') }
			: { text: t('account.loading') }}
		testid="admin-accounts"
	>
		{#snippet cell(account, column)}
			<!-- Every cell opens the same account, so a tap anywhere on the row does; only the
				     email is in the tab order. -->
			<button
				type="button"
				class="open"
				class:end={column.align === 'end'}
				tabindex={column.id === 'email' ? undefined : -1}
				onclick={() => open(account)}
			>
				{#if column.id === 'email'}
					<span class="email">{account.email}</span>
				{:else if column.id === 'username'}
					{account.username ?? none}
				{:else if column.id === 'role'}
					{roleWord(account)}
				{:else if column.id === 'plan'}
					{planWord(account.pro)}
				{:else if column.id === 'devices'}
					{account.devices}
				{:else if column.id === 'lastUsed'}
					{date(account.lastSeenAt)}
				{:else}
					{date(account.createdAt)}
				{/if}
			</button>
		{/snippet}
	</DataTable>
{/snippet}

<!-- Refresh is always there, disabled until it applies, so nothing moves when the list appears. -->
<Page title={t('account.admin.title')}>
	{#snippet actions()}
		<IconButton
			icon="refresh"
			label={t('errors.diag.refresh')}
			disabled={access !== 'open' || !accounts}
			onclick={refresh}
		/>
	{/snippet}
	<AdminGate text={t('account.admin.adminsOnly')} {failed} onRetry={() => void load()}>
		<Tabs
			bind:value={tab}
			label={t('account.admin.title')}
			dense
			tabs={[
				{ value: 'all', label: t('account.admin.all') },
				{ value: 'usage', label: t('account.usage') },
				{ value: 'given', label: t('account.admin.givenPro') }
			]}
		>
			{#snippet panel(shownTab: typeof tab)}
				{#if shownTab === 'all'}{@render everyone()}
				{:else if shownTab === 'usage'}<AccountUsagePanel
						accounts={accounts ?? []}
						onPick={(picked) => (usageOf = picked)}
					/>
				{:else}<GivenProPanel accounts={accounts ?? []} onDone={() => void refresh()} />{/if}
			{/snippet}
		</Tabs>
	</AdminGate>
</Page>

<Dialog bind:open={detailsOpen} title={shown?.email ?? t('account.admin.title')} size="wide">
	{#if shown}
		<div class="account" data-testid="admin-account">
			{#if shown.closing}
				<div class="banner" data-testid="admin-account-closing">
					<div>
						<strong>{t('act.erased', { date: intl.date(shown.closing.until) })}</strong>
						<span class="muted">
							{t('act.closedBy', {
								name: nameWords(shown.closing.by),
								date: intl.date(shown.closing.at),
								rule: reasonWords(shown.closing.rule)
							})}
						</span>
					</div>
					<Button variant="quiet" icon="undo" onclick={() => ask('keep-account')}>
						{t('act.button.keep-account')}
					</Button>
				</div>
			{:else if shown.suspended}
				<div class="banner" data-testid="admin-account-suspended">
					<div>
						<strong>{untilWords(shown.suspended.until)}</strong>
						<span class="muted">{reasonWords(shown.suspended.rule)}</span>
					</div>
					<Button variant="quiet" icon="undo" onclick={() => ask('lift')}>
						{t('act.button.lift')}
					</Button>
				</div>
			{/if}
			<ul>
				<ItemRow
					icon="charts"
					name={t('account.usage.thisMonth')}
					line={used ? roomsWords(used) : none}
					onclick={usage && shown
						? () => (usageOf = { account: shown!.id, name: nameOf(shown!), month: usage!.month })
						: undefined}
				>
					{#snippet state()}{#if usage && used}{usd(costOf(used, usage.month))}<Icon
								name="forward"
							/>{/if}{/snippet}
				</ItemRow>
				<ItemRow
					icon="report"
					name={t('account.admin.reports')}
					line={newest(record?.reports[0]?.createdAt)}
					onclick={record?.reports.length ? () => (listing = 'reports') : undefined}
				>
					{#snippet state()}{#if record}<CountBadge count={record.reports.length} />{/if}{/snippet}
				</ItemRow>
				<ItemRow
					icon="history"
					name={t('account.admin.acts')}
					line={record?.acts.length ? doneWords(record.acts[0]) : none}
					onclick={record?.acts.length ? () => (listing = 'acts') : undefined}
				>
					{#snippet state()}{#if record}<CountBadge count={record.acts.length} />{/if}{/snippet}
				</ItemRow>
				<ItemRow
					icon="gift"
					name={t(ownGiven ? 'act.row.take-pro' : 'act.row.give-pro')}
					line={ownGiven
						? t('account.admin.givenFor', { reason: ownGiven.reason })
						: t('act.line.give-pro')}
					onclick={busy || closed ? undefined : givenAct}
				>
					{#snippet state()}{#if shown?.given}{givenWords(shown.given)}{/if}{#if !closed}<Icon
								name="forward"
							/>{/if}{/snippet}
				</ItemRow>
				{#each actions as { action, icon, off } (action)}
					<ItemRow
						{icon}
						name={t(`act.row.${action}`, { name: shown.username ?? shown.email })}
						line={t(`act.line.${action}`)}
						onclick={off || busy ? undefined : () => ask(action)}
					>
						{#snippet state()}{#if !off}<Icon name="forward" />{/if}{/snippet}
					</ItemRow>
				{/each}
				<ItemRow
					icon="signOut"
					name={t('account.admin.signOut')}
					line={t('account.admin.onDevices', { count: shown.devices })}
					onclick={busy || !shown.devices ? undefined : () => (confirmOpen = true)}
				>
					{#snippet state()}{#if shown?.devices}<Icon name="forward" />{/if}{/snippet}
				</ItemRow>
			</ul>
			<dl>
				<dt>{t('account.you.username')}</dt>
				<dd data-testid="admin-account-username">{shown.username ?? none}</dd>
				<dt>{t('support.name')}</dt>
				<dd data-testid="admin-account-credits">{shown.creditsName ?? none}</dd>
				<dt>{t('account.you.role')}</dt>
				<dd data-testid="admin-account-role">{roleWord(shown)}</dd>
				<dt>{t('account.you.plan')}</dt>
				<dd data-testid="admin-account-plan">{planWord(shown.pro)}</dd>
				<dt>{t('account.you.password')}</dt>
				<dd>{shown.hasPassword ? t('account.you.passwordSet') : none}</dd>
				<dt>{t('account.admin.lastUsed')}</dt>
				<dd>{date(shown.lastSeenAt)}</dd>
				<dt>{t('account.you.since')}</dt>
				<dd>{date(shown.createdAt)}</dd>
				<dt>{t('account.you.id')}</dt>
				<dd>{shown.id}</dd>
			</dl>
		</div>
	{/if}
</Dialog>

<Dialog
	bind:open={() => listing !== undefined, (open) => (listing = open ? listing : undefined)}
	title={t(listing === 'acts' ? 'account.admin.acts' : 'account.admin.reports')}
	description={shown?.email}
>
	<ul data-testid="admin-account-record">
		{#if listing === 'reports'}
			{#each record?.reports ?? [] as report (report.id)}
				<ItemRow
					icon="report"
					name={`#${report.id} ${report.title}`}
					line={date(report.createdAt)}
					href={`${resolve('/reports')}#${report.id}`}
				>
					{#snippet state()}{t(`reports.status.${report.status}`)}{/snippet}
				</ItemRow>
			{/each}
		{:else}
			{#each record?.acts ?? [] as act (act.id)}
				<ItemRow icon="history" name={doneWords(act)} line={act.reason ?? whyWords(act)}>
					{#snippet state()}{date(act.at)}{/snippet}
				</ItemRow>
			{/each}
		{/if}
	</ul>
</Dialog>

<AccountUsageDialog
	bind:picked={usageOf}
	onAccount={detailsOpen
		? undefined
		: (id) => {
				const account = accounts?.find((a) => a.id === id);
				if (account) open(account);
			}}
/>
<ActSheet bind:this={sheet} onDone={done} />
<GiveProSheet
	bind:this={giveSheet}
	accounts={accounts ?? []}
	{reasons}
	onDone={() => void refresh().then(() => shown && readRecord(shown.id))}
/>
<ConfirmDialog
	bind:open={confirmOpen}
	title={t('account.admin.signOutTitle')}
	description={t('account.admin.signOutText', { email: shown?.email ?? '' })}
	danger
	disabled={busy}
	onConfirm={() => void signOut()}
/>

<style>
	/* The whole row opens the account. */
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
	.open.end {
		text-align: end;
	}
	:global([data-testid='admin-accounts'] tr:has(.open:hover)) {
		background: var(--surface-hover);
	}
	.email {
		font-family: var(--font-account);
	}
	dl {
		margin: 0;
		display: grid;
		grid-template-columns: auto 1fr;
		align-items: center;
		gap: var(--space-1) var(--space-3);
	}
	dt {
		color: var(--on-surface-muted);
	}
	/* What people read and type exactly, in the plain account font, as Account settings. */
	dd {
		margin: 0;
		overflow-wrap: anywhere;
		font-family: var(--font-account);
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.account {
		display: grid;
		gap: var(--space-4);
	}
	/* Its button goes under the words on a narrow screen. */
	.banner {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		padding: var(--space-3);
		border: var(--card-border);
		border-radius: var(--radius-md);
	}
	.banner div {
		display: grid;
		flex: 1 1 15rem;
	}
	.muted {
		font-size: 0.9em;
		color: var(--on-surface-muted);
	}
</style>
