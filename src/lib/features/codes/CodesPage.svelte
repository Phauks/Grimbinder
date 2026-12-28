<script lang="ts">
	import { untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import { promoState, usesInAll, type PromoSummary } from '#lib/core/promo/promo.ts';
	import AdminGate from '#lib/features/account/AdminGate.svelte';
	import { adminAccess } from '#lib/features/account/admin-access.svelte.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Meter from '#lib/ui/primitives/Meter.svelte';
	import DataTable from '#lib/ui/table/DataTable.svelte';
	import type { DataColumn } from '#lib/ui/table/data-column.ts';
	import CodeDetails from './CodeDetails.svelte';
	import { askCodes } from './codes-api.ts';
	import { givesWords, usedWords } from './reward-words.ts';

	/** The codes admins hand out (plan M216), newest first; `/codes#<id>` opens one. */
	const access = $derived(adminAccess.current);
	let promos = $state.raw<PromoSummary[]>();
	let failed = $state(false);
	let details = $state<ReturnType<typeof CodeDetails>>();

	async function load(): Promise<void> {
		try {
			({ promos } = await askCodes({ ask: 'list' }));
			failed = false;
		} catch {
			if (await adminAccess.stillAdmin()) failed = true;
		}
	}
	$effect(() => {
		if (access === 'open') untrack(() => void load().then(openLinked));
	});
	function openLinked(): void {
		const linked = promos?.find(({ id }) => id === location.hash.slice(1));
		if (linked) details?.show(linked);
	}

	const stateOf = (promo: PromoSummary) => promoState(promo.settings, promo.on, promo, Date.now());
	function stateWords(promo: PromoSummary): string {
		const state = stateOf(promo);
		return state === 'not-yet'
			? t('codes.starts', { date: intl.date(promo.settings.from) })
			: t(`codes.state.${state}`);
	}
	const makeWords = ({ settings: { make } }: PromoSummary) =>
		make.kind === 'shared' ? t('codes.shared') : t('codes.count', { count: make.count });
	const lastDay = ({ settings: { until } }: PromoSummary) =>
		until === null ? t('codes.noEnd') : intl.date(until);

	type Column = 'name' | 'gives' | 'used' | 'until' | 'state';
	const columns = $derived<DataColumn<Column, PromoSummary>[]>([
		{
			id: 'name',
			label: t('codes.name'),
			rowHeader: true,
			flush: true,
			width: 'minmax(11rem, 26fr)',
			value: ({ settings }) => settings.name
		},
		{
			id: 'gives',
			label: t('codes.gives'),
			flush: true,
			wide: true,
			width: 'minmax(10rem, 24fr)',
			value: ({ settings }) => givesWords(settings)
		},
		{
			id: 'used',
			label: t('codes.used'),
			flush: true,
			secondLine: true,
			width: 'minmax(7rem, 16fr)',
			value: usedWords
		},
		{
			id: 'until',
			label: t('codes.lastDay'),
			flush: true,
			wide: true,
			width: 'minmax(8rem, 15fr)',
			value: lastDay
		},
		{
			id: 'state',
			label: t('codes.state'),
			flush: true,
			secondLine: true,
			width: 'minmax(7rem, 13fr)',
			value: stateWords
		}
	]);
</script>

<Page title={t('codes.title')}>
	{#snippet actions()}
		<IconButton icon="add" label={t('codes.new')} href={resolve('/codes/new')} inApp />
	{/snippet}
	<AdminGate text={t('codes.adminsOnly')} {failed} onRetry={() => void load()}>
		<DataTable
			label={t('codes.title')}
			{columns}
			rows={promos ?? []}
			key={({ id }) => id}
			narrow="hide"
			fit="container"
			hideKey="codes"
			pageSize={50}
			none={promos ? { icon: 'gift', text: t('codes.empty') } : { text: t('account.loading') }}
			testid="codes"
		>
			{#snippet cell(promo, column)}
				{@const most = usesInAll(promo.settings)}
				<button
					type="button"
					class="open"
					class:past={['ended', 'used-up', 'off'].includes(stateOf(promo))}
					tabindex={column.id === 'name' ? undefined : -1}
					onclick={() => details?.show(promo)}
				>
					{#if column.id === 'name'}
						<span class="name">{promo.settings.name}</span>
						<span class="muted">{makeWords(promo)}</span>
					{:else if column.id === 'gives'}{givesWords(promo.settings)}
					{:else if column.id === 'used'}
						{usedWords(promo)}
						{#if most !== null}
							<span class="meter"
								><Meter have={promo.used} of={most} quiet={stateOf(promo) !== 'on'} /></span
							>
						{/if}
					{:else if column.id === 'until'}{lastDay(promo)}
					{:else}{stateWords(promo)}{/if}
				</button>
			{/snippet}
		</DataTable>
	</AdminGate>
</Page>

<CodeDetails bind:this={details} onChanged={(next) => (promos = next.promos)} />

<style>
	.open {
		display: grid;
		gap: var(--space-1);
		align-content: center;
		width: 100%;
		height: 100%;
		min-height: var(--tap-target);
		padding: var(--space-2) 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		text-align: start;
		cursor: pointer;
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
