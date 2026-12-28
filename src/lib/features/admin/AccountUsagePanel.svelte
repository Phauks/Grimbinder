<script lang="ts">
	import type { AdminAccount } from '#lib/core/protocol/account/admin-accounts-protocol.ts';
	import { allBytes, billOf, costOf, monthCallGb } from '#lib/core/protocol/admin/usage-costs.ts';
	import {
		NO_ACCOUNT,
		usageMonth,
		type Sign,
		type UsageList,
		type UsageNumbers
	} from '#lib/core/protocol/admin/usage-protocol.ts';
	import { FREE_GB_PER_MONTH } from '#lib/core/sync/voice-limits.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import StatCards from '#lib/ui/layout/StatCards.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import type { DataColumn } from '#lib/ui/table/data-column.ts';
	import DataTable, { type DataSort } from '#lib/ui/table/DataTable.svelte';
	import { loadUsage } from './account-usage-api.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import { signName } from './sign-words.ts';
	import { callSize, monthName, sizeWords, usd } from './usage-words.ts';

	/**
	 * What each account used in a month and what that cost, the dearest first (plan M217; Trevor,
	 * 2026-12-27). The cost is at full price, so it says who uses most even while the free
	 * allowances cover everyone.
	 */
	interface Props {
		accounts: readonly AdminAccount[];
		/** A row was pressed. */
		onPick: (picked: { account: string; name: string; month: string }) => void;
	}
	let { accounts, onPick }: Props = $props();

	let list = $state.raw<UsageList>();
	let month = $state(usageMonth(Date.now()));

	async function load(asked: string) {
		try {
			const got = await loadUsage(asked);
			if (asked === month) list = got;
		} catch {
			toast(t('account.usage.loadFailed'), t('reports.sendFailedDetail'));
		}
	}
	$effect(() => void load(month));

	type Row = {
		account: string;
		name: string;
		numbers: UsageNumbers;
		cost: number;
		signs: readonly Sign[];
	};
	type Column = 'name' | 'cost' | 'calls' | 'rooms' | 'stored' | 'helper' | 'emails';

	const rows = $derived.by<Row[]>(() => {
		const names = new Map([
			[NO_ACCOUNT, t('account.usage.noAccount')] as const,
			...accounts.map((a) => [a.id, a.username ?? t('reports.noUsername')] as const)
		]);
		return (list?.rows ?? []).flatMap(({ account, numbers, signs = [] }) => {
			const name = names.get(account);
			return name === undefined
				? []
				: [{ account, name, numbers, signs, cost: costOf(numbers, list!.month) }];
		});
	});
	const total = $derived(rows.reduce((sum, { cost }) => sum + cost, 0));
	const gb = (size: number) => t('server.usage.gb', { size: intl.number(Math.round(size)) });

	const number = { flush: true, sortable: true, align: 'end' } as const;
	const columns = $derived<DataColumn<Column, Row>[]>([
		{
			id: 'name',
			label: t('account.usage.account'),
			rowHeader: true,
			flush: true,
			sortable: true,
			width: 'minmax(11rem, 30fr)',
			value: (row) => row.name
		},
		{
			...number,
			id: 'cost',
			label: t('account.usage.cost'),
			secondLine: true,
			width: 'minmax(5rem, 10fr)',
			value: (row) => row.cost
		},
		{
			...number,
			id: 'calls',
			label: t('account.usage.callData'),
			secondLine: true,
			width: 'minmax(6rem, 11fr)',
			value: (row) => row.numbers.calls ?? 0
		},
		{
			...number,
			id: 'rooms',
			label: t('account.usage.rooms'),
			wide: true,
			width: 'minmax(5rem, 9fr)',
			value: (row) => row.numbers.rooms ?? 0
		},
		{
			...number,
			id: 'stored',
			label: t('account.usage.stored'),
			wide: true,
			width: 'minmax(5.5rem, 10fr)',
			value: (row) => allBytes(row.numbers)
		},
		{
			...number,
			id: 'helper',
			label: t('account.usage.helper'),
			wide: true,
			wider: true,
			width: 'minmax(5rem, 9fr)',
			value: (row) => row.numbers.helper ?? 0
		},
		{
			...number,
			id: 'emails',
			label: t('account.usage.emails'),
			wide: true,
			wider: true,
			width: 'minmax(5rem, 9fr)',
			value: (row) => row.numbers.emails ?? 0
		}
	]);

	let sort = $state<DataSort<Column>>({ column: 'cost', direction: 'descending' });
	function onSort(column: Column) {
		sort =
			sort.column === column
				? { column, direction: sort.direction === 'ascending' ? 'descending' : 'ascending' }
				: { column, direction: column === 'name' ? 'ascending' : 'descending' };
	}
	const sorted = $derived.by(() => {
		const value = columns.find(({ id }) => id === sort.column)!.value!;
		const way = sort.direction === 'ascending' ? 1 : -1;
		return rows.toSorted((a, b) => {
			const [x, y] = [value(a), value(b)];
			const order =
				typeof x === 'number' && typeof y === 'number' ? x - y : a.name.localeCompare(b.name);
			return order * way || a.name.localeCompare(b.name);
		});
	});

	const said = (row: Row, column: Column): string => {
		if (column === 'name') return row.name;
		if (column === 'cost') return usd(row.cost);
		if (column === 'calls') return callSize(row.numbers.calls ?? 0);
		if (column === 'stored') return sizeWords(allBytes(row.numbers));
		return intl.number(row.numbers[column] ?? 0);
	};
</script>

<div class="top">
	<StatCards
		stats={[
			{ label: t('account.usage.fullPrice'), value: usd(total) },
			{
				label: t('account.usage.bill'),
				value: usd(list ? billOf(list.rows, list.month, list.callGb) : 0)
			},
			{
				label: t('account.usage.callsFree', { size: gb(FREE_GB_PER_MONTH) }),
				value: gb(list ? monthCallGb(list.rows, list.callGb) : 0)
			}
		]}
	/>
	<div class="month">
		<Select
			label={t('server.usage.month')}
			value={month}
			options={(list?.months ?? [month]).map((value) => ({ value, label: monthName(value) }))}
			onChange={(value) => (month = value)}
		/>
	</div>
</div>
<DataTable
	label={t('account.usage')}
	{columns}
	rows={sorted}
	key={(row) => row.account || 'none'}
	{sort}
	{onSort}
	narrow="hide"
	fit="container"
	pageSize={50}
	none={list ? { icon: 'accounts', text: t('none.accounts') } : { text: t('account.loading') }}
	testid="account-usage"
>
	{#snippet cell(row, column)}
		{#if row.account === NO_ACCOUNT}
			<span class="cell muted" class:end={column.align === 'end'} class:cost={column.id === 'cost'}
				>{said(row, column.id)}</span
			>
		{:else}
			<!-- Every cell opens the same person; only the name is in the tab order. -->
			<button
				type="button"
				class="cell"
				class:end={column.align === 'end'}
				class:cost={column.id === 'cost'}
				tabindex={column.id === 'name' ? undefined : -1}
				onclick={() => onPick({ account: row.account, name: row.name, month: list!.month })}
			>
				{said(row, column.id)}
				{#if column.id === 'name'}
					{#each row.signs as sign (sign)}
						<span class="sign"><Icon name="flag" />{signName(sign)}</span>
					{/each}
				{/if}
			</button>
		{/if}
	{/snippet}
</DataTable>

<style>
	.top {
		display: flex;
		flex-wrap: wrap;
		align-items: end;
		justify-content: space-between;
		gap: var(--space-3) var(--space-4);
		padding-block: var(--space-4) var(--space-3);
	}
	.month {
		min-width: 12rem;
	}
	.cell {
		display: block;
		width: 100%;
		min-height: var(--tap-target);
		padding: var(--row-pad) 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		text-align: start;
		overflow-wrap: anywhere;
	}
	button.cell {
		height: 100%;
		cursor: pointer;
	}
	.end {
		text-align: end;
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	.cost {
		font-weight: 700;
	}
	/* On a phone the cost starts the second line, under the name. */
	@media (max-width: 40rem) {
		.cost {
			text-align: start;
		}
	}
	.sign {
		display: flex;
		align-items: center;
		gap: 0.35em;
		font-size: 0.85em;
		font-weight: var(--text-weight);
		color: var(--on-surface-muted);
	}
	.muted {
		color: var(--on-surface-muted);
	}
	:global([data-testid='account-usage'] tr:has(button.cell:hover)) {
		background: var(--surface-hover);
	}
</style>
