<script lang="ts">
	import {
		byPeople,
		LOAD_PARTS,
		LOAD_PERIODS,
		LOAD_SETTINGS,
		type LoadBar,
		type LoadFigures,
		type LoadPart,
		type LoadPartId,
		type LoadPeriod,
		type LoadReport
	} from '#lib/core/protocol/admin/load-protocol.ts';
	import {
		isClose,
		limitsOf,
		siteTotals,
		troubleOf,
		type LoadLimit
	} from '#lib/core/protocol/admin/load-warnings.ts';
	import type { BarSpan } from '#lib/core/stats/chart-bars.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import BarChart from '#lib/ui/charts/BarChart.svelte';
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import ItemRow from '#lib/ui/layout/ItemRow.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Meter from '#lib/ui/primitives/Meter.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { loadReport } from './load-api.ts';
	import { partName, seconds, used, warningWords, withOthers } from './load-words.ts';
	import LoadEmails from './LoadEmails.svelte';

	/**
	 * How busy the server is (M219; Trevor, 2026-12-27, picked "Everything on one page"): whether
	 * it keeps up now, four charts, the busiest parts and the limits, all in Cloudflare's figures
	 * (worker/load.ts).
	 */

	let period = $state<LoadPeriod>('day');
	let report = $state.raw<LoadReport>();
	/** The period `report` is about: the one chosen, once its figures are here. */
	let shown = $state<LoadPeriod>('day');
	let emails = $state(false);

	/** The page as it is before the figures arrive, so nothing moves when they do. */
	const EMPTY: LoadFigures = {
		bars: [],
		parts: LOAD_PARTS.map((part) => ({ part, requests: 0, own: 0, failed: 0 })),
		month: { requests: { all: 0, app: 0 }, writes: { all: 0, app: 0 } }
	};
	const figures = $derived(report?.figures ?? EMPTY);
	const settings = $derived(report?.settings ?? LOAD_SETTINGS);
	const totals = $derived(siteTotals(figures));
	const site = $derived(troubleOf(totals, settings));

	const PERIOD_NAMES = {
		hour: 'server.load.period.hour',
		day: 'server.load.period.day',
		week: 'room.gameHistory.days7',
		month: 'room.gameHistory.days30'
	} as const;
	const SPANS: Record<LoadPeriod, BarSpan> = {
		hour: 'minutes',
		day: 'hour',
		week: 'day',
		month: 'day'
	};
	const PART_ICONS: Record<LoadPartId, IconSlot> = {
		games: 'grimoire',
		accounts: 'accounts',
		workshop: 'library',
		status: 'status',
		other: 'more'
	};
	const LIMIT_ICONS: Record<LoadLimit, IconSlot> = {
		busiest: 'timer',
		memory: 'diagnostics',
		'month-requests': 'charts',
		'month-writes': 'data'
	};

	const number = (n: number) => intl.number(n);
	const UNKNOWN = t('server.usage.unknown');
	/** A number, once there are figures: 0 would say that nothing happened. */
	const known = (words: string) => (report?.figures ? words : UNKNOWN);
	const charts = $derived(
		[
			{
				label: t('server.load.requests'),
				total: number(figures.bars.reduce((sum, bar) => sum + byPeople(bar), 0)),
				of: byPeople,
				say: number,
				bad: false
			},
			{
				label: t('server.load.slowest'),
				total: seconds(figures.slowMs ?? 0),
				of: (bar: LoadBar) => bar.slowMs ?? 0,
				say: seconds,
				bad: site.slow
			},
			{
				label: t('server.load.failed'),
				total: number(totals.failed),
				of: (bar: LoadBar) => bar.failed,
				say: number,
				bad: site.failing
			},
			{
				label: t('server.load.refused'),
				total: number(totals.refused),
				of: (bar: LoadBar) => bar.refused,
				say: number,
				bad: false
			}
		].map((chart) => ({
			...chart,
			bars: figures.bars.map((bar) => ({ from: bar.at, to: bar.at, value: chart.of(bar) }))
		}))
	);
	const mostOfAPart = $derived(Math.max(1, ...figures.parts.map(byPeople)));
	function partLine({ usualMs, failed }: LoadPart): string {
		if (!report?.figures) return UNKNOWN;
		const count = number(failed);
		if (usualMs === undefined)
			return failed ? t('server.load.someFailed', { count }) : t('server.load.noneFailed');
		const time = seconds(usualMs);
		return failed
			? t('server.load.usuallyFailed', { time, count })
			: t('server.load.usually', { time });
	}
	/**
	 * A month's allowance is shared by every project on the Cloudflare account, so its row counts
	 * this app's own use, and the line under it says what all of them used (Trevor, 2026-12-28).
	 */
	const limits = $derived(
		limitsOf(figures).map((limit) => {
			const { kind, part } = limit;
			const close = isClose(limit, settings);
			if (kind === 'busiest' || kind === 'memory')
				return { ...limit, close, line: known(part ? partName(part) : t('common.none')) };
			const { all, app } = figures.month[kind === 'month-requests' ? 'requests' : 'writes'];
			return { ...limit, have: app, close, line: known(withOthers(all)) };
		})
	);

	/** The check runs every five minutes; without figures it can't say anything new. */
	const CHECK_OLD_MS = 20 * 60_000;
	const health = $derived.by(() => {
		if (!report) return { icon: 'info', title: t('account.loading'), detail: '' } as const;
		const { checkedAt, warnings } = report;
		const wrong = warningWords(warnings);
		if (!report.figures || (checkedAt && Date.now() - checkedAt > CHECK_OLD_MS))
			return {
				icon: 'info',
				title: t('server.load.unknown'),
				detail: t('server.load.unread')
			} as const;
		if (!checkedAt)
			return {
				icon: 'info',
				title: t('server.load.unknown'),
				detail: t('server.load.unchecked')
			} as const;
		if (wrong) return { icon: 'warning', ...wrong } as const;
		return {
			icon: 'check',
			title: t('server.load.fine'),
			detail: t('server.load.fineDetail')
		} as const;
	});

	async function load(wanted: LoadPeriod) {
		try {
			const answer = await loadReport(wanted);
			// Another period may have been chosen meanwhile.
			if (wanted !== period) return;
			report = answer;
			shown = wanted;
		} catch {
			toast(t('server.load.loadFailed'), t('reports.sendFailedDetail'));
		}
	}
	$effect(() => void load(period));
</script>

<div class="all">
	<div class="health" class:bad={health.icon === 'warning'} data-testid="load-health">
		<span class="icon"><Icon name={health.icon} /></span>
		<div class="words">
			<strong>{health.title}</strong>
			<p>{health.detail}</p>
		</div>
		<div class="end">
			<Button variant="quiet" icon="alerts" disabled={!report} onclick={() => (emails = true)}
				>{t('server.load.emails')}</Button
			>
		</div>
	</div>
	<div class="period">
		<Select
			label={t('room.gameHistory.period')}
			value={period}
			options={LOAD_PERIODS.map((value) => ({ value, label: t(PERIOD_NAMES[value]) }))}
			onChange={(value) => (period = value)}
		/>
	</div>
	<div class="charts">
		{#each charts as { label, total, bars, say, bad } (label)}
			<section>
				<h3>
					{label}
					<b
						>{#if bad}<Icon name="warning" />{/if}
						{known(total)}</b
					>
				</h3>
				<BarChart {label} {bars} span={SPANS[shown]} {say} />
			</section>
		{/each}
	</div>
	<div class="halves">
		<PageSection title={t('server.load.parts')}>
			<ul data-testid="load-parts">
				{#each figures.parts as part (part.part)}
					{@const trouble = troubleOf(part, settings)}
					{@const bad = trouble.slow || trouble.failing}
					<ItemRow
						icon={bad ? 'warning' : PART_ICONS[part.part]}
						name={partName(part.part)}
						line={partLine(part)}
						have={bad}
					>
						{#snippet state()}
							<span class="much"
								><span>{known(number(byPeople(part)))}</span><Meter
									have={byPeople(part)}
									of={mostOfAPart}
								/></span
							>
						{/snippet}
					</ItemRow>
				{/each}
			</ul>
		</PageSection>
		<PageSection title={t('server.load.limits')}>
			<ul data-testid="load-limits">
				{#each limits as limit (limit.kind)}
					<ItemRow
						icon={limit.close ? 'warning' : LIMIT_ICONS[limit.kind]}
						name={t(`server.load.${limit.kind}`)}
						line={limit.line}
						have={limit.close}
					>
						{#snippet state()}
							<span class="much"
								><span>{known(used(limit))}</span><Meter have={limit.have} of={limit.of} /></span
							>
						{/snippet}
					</ItemRow>
				{/each}
			</ul>
		</PageSection>
	</div>
</div>

{#if report}
	<LoadEmails
		bind:open={emails}
		{settings}
		onSaved={(saved) => {
			if (report) report = { ...report, settings: saved };
		}}
	/>
{/if}

<style>
	.all {
		display: grid;
		gap: var(--space-4);
		container-type: inline-size;
	}
	.health {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--space-3);
		padding: var(--space-3);
		border-radius: var(--radius-md);
		border-inline-start: 0.3rem solid transparent;
		background: var(--surface-raised);
	}
	.bad {
		border-inline-start-color: var(--danger);
	}
	.icon {
		display: grid;
		font-size: 1.6rem;
		color: var(--heading);
	}
	/* Room for the longest state, so nothing under it moves when it changes. */
	.words {
		min-block-size: 2lh;
		align-content: center;
	}
	p {
		margin: 0;
		color: var(--on-surface-muted);
	}
	.period {
		justify-self: start;
	}
	.charts {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 13rem), 1fr));
		gap: var(--space-3) var(--space-4);
	}
	h3 {
		margin: 0;
		font-size: 1rem;
		font-weight: inherit;
		color: var(--on-surface-muted);
	}
	b {
		font-family: var(--font-heading);
		font-size: 1.3rem;
		font-weight: inherit;
		color: var(--heading);
	}
	b :global(svg) {
		vertical-align: -0.12em;
	}
	.halves {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 24rem), 1fr));
		gap: var(--space-4) calc(2 * var(--u));
		align-items: start;
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.much {
		display: grid;
		gap: 0.35rem;
		min-inline-size: 7.5rem;
		text-align: end;
		font-variant-numeric: tabular-nums;
	}
	@container (max-width: 42rem) {
		.health {
			grid-template-columns: auto minmax(0, 1fr);
		}
		.words {
			min-block-size: 3lh;
		}
		.end {
			grid-column: 1 / -1;
			display: grid;
		}
	}
</style>
