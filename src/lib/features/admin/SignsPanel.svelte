<script lang="ts">
	import type { SignRow } from '#lib/core/protocol/admin/usage-protocol.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import type { DataColumn } from '#lib/ui/table/data-column.ts';
	import DataTable from '#lib/ui/table/DataTable.svelte';
	import { amountWords, limitWords, SIGN_ICONS, signName } from './sign-words.ts';

	/**
	 * What stands out in what people used, were reported for or had taken down (plan M217). An admin
	 * looks and decides; nothing happens by itself.
	 */
	interface Props {
		/** Undefined until they are read. */
		signs: readonly SignRow[] | undefined;
		onPick: (sign: SignRow) => void;
	}
	let { signs, onPick }: Props = $props();

	type Column = 'what' | 'who' | 'much' | 'over';
	const who = (row: SignRow) => row.name ?? t('reports.noUsername');
	const much = (row: SignRow) => amountWords(row.sign, row.amount, row);
	const columns = $derived<DataColumn<Column, SignRow>[]>([
		{
			id: 'what',
			label: t('account.sign.what'),
			rowHeader: true,
			flush: true,
			width: 'minmax(11rem, 31fr)',
			value: (row) => signName(row.sign)
		},
		{
			id: 'who',
			label: t('account.usage.account'),
			flush: true,
			secondLine: true,
			width: 'minmax(6rem, 25fr)',
			value: who
		},
		{
			id: 'much',
			label: t('account.sign.much'),
			flush: true,
			secondLine: true,
			width: 'minmax(8rem, 24fr)',
			value: much
		},
		{
			id: 'over',
			label: t('account.sign.shownOver'),
			flush: true,
			wide: true,
			width: 'minmax(6rem, 16fr)',
			value: (row) => limitWords(row.sign)
		}
	]);
</script>

<DataTable
	label={t('reports.tab.look')}
	{columns}
	rows={signs ?? []}
	key={(row) => `${row.month} ${row.account} ${row.sign}`}
	narrow="hide"
	fit="container"
	pageSize={50}
	none={signs ? { icon: 'flag', text: t('account.sign.none') } : { text: t('account.loading') }}
	testid="account-signs"
>
	{#snippet cell(row, column)}
		<!-- Every cell opens the same person; only the sign is in the tab order. -->
		<button
			type="button"
			class="open"
			tabindex={column.id === 'what' ? undefined : -1}
			onclick={() => onPick(row)}
		>
			{#if column.id === 'what'}
				<span class="what">
					<span class="mark"><Icon name={SIGN_ICONS[row.sign]} /></span>{signName(row.sign)}
				</span>
			{:else if column.id === 'who'}
				{who(row)}
			{:else if column.id === 'much'}
				{much(row)}
			{:else}
				<span class="muted">{limitWords(row.sign)}</span>
			{/if}
		</button>
	{/snippet}
</DataTable>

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
	.what {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}
	.mark {
		color: var(--heading);
		font-size: 1.25em;
		line-height: 1;
	}
	.muted {
		color: var(--on-surface-muted);
	}
	:global([data-testid='account-signs'] tr:has(.open:hover)) {
		background: var(--surface-hover);
	}
</style>
