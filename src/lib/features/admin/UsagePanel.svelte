<script lang="ts">
	import { costOfGb, FREE_GB_PER_MONTH, monthForecastGb } from '#lib/core/sync/voice-limits.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import ItemRow from '#lib/ui/layout/ItemRow.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import StatCards from '#lib/ui/layout/StatCards.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { adminStatus } from './admin-status.svelte.ts';
	import BarChart from '#lib/ui/charts/BarChart.svelte';
	import { loadCallDays } from './call-days-api.ts';
	import {
		daysOfMonth,
		monthBars,
		monthOf,
		utcDay,
		type DayValue
	} from '#lib/core/stats/chart-bars.ts';

	/**
	 * The call data every room sent in a month, against the free allowance and the two limits
	 * that keep calls inside it (core/sync/voice-limits.ts), and how it went day by day and month
	 * by month (Trevor, 2026-12-23). Cloudflare counts the month in UTC.
	 */
	const now = new Date();
	const calls = $derived(adminStatus.current?.calls);
	const today = utcDay(now.getTime());

	let days = $state.raw<DayValue[]>([]);
	let month = $state(monthOf(today));
	const current = $derived(month === monthOf(today));
	const months = $derived(monthBars(days, today));
	const shown = $derived(months.find((bar) => monthOf(bar.from) === month));
	const used = $derived(current ? calls?.usedGb : shown?.value);
	const monthName = (bar: { from: string }) =>
		intl.date(new Date(bar.from), { month: 'long', year: 'numeric', timeZone: 'UTC' });
	/** The months there is anything about, newest first. */
	const choices = $derived.by(() => {
		const first = months.findIndex((bar) => bar.value > 0);
		return months
			.slice(first < 0 ? -1 : first)
			.reverse()
			.map((bar) => ({ value: monthOf(bar.from), label: monthName(bar) }));
	});

	async function load() {
		try {
			days = (await loadCallDays()).map(({ day, gb }) => [day, gb] as const);
		} catch {
			toast(t('server.usage.loadFailed'), t('reports.sendFailedDetail'));
		}
	}
	$effect(() => void load());

	const nextMonth = intl.date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1), {
		day: 'numeric',
		month: 'long',
		timeZone: 'UTC'
	});

	const number = (gb: number) => intl.number(gb, { maximumFractionDigits: gb < 10 ? 1 : 0 });
	const size = (gb: number) => t('server.usage.gb', { size: number(gb) });
	const known = (say: (gb: number) => string) =>
		used === undefined ? t('server.usage.unknown') : say(used);
	const dollars = (amount: number) =>
		intl.number(amount, { style: 'currency', currency: 'USD', minimumFractionDigits: 2 });
	/** How far along the bar, which ends at the free allowance. */
	const along = (gb: number) => `${Math.min(100, (gb / FREE_GB_PER_MONTH) * 100)}%`;
	const marks = $derived(calls ? [calls.audioOnlyGb, calls.stopGb] : []);
</script>

<PageSection title={t('server.usage.title')}>
	<div class="month">
		<Select
			label={t('server.usage.month')}
			value={month}
			options={choices}
			onChange={(value) => (month = value)}
		/>
	</div>
	<div class="usage" data-testid="call-usage">
		<div>
			<div class="marks" aria-hidden="true">
				{#each marks as gb (gb)}<span style:inset-inline-start={along(gb)}>{number(gb)}</span
					>{/each}
			</div>
			<div
				class="bar"
				role="meter"
				aria-label={t('server.usage.level')}
				aria-valuemin="0"
				aria-valuemax={FREE_GB_PER_MONTH}
				aria-valuenow={Math.min(FREE_GB_PER_MONTH, Math.round(used ?? 0))}
				aria-valuetext={known(size)}
			>
				<span class="used" style:inline-size={along(used ?? 0)}></span>
				{#each marks as gb (gb)}<span class="mark" style:inset-inline-start={along(gb)}
					></span>{/each}
			</div>
			<div class="ends" aria-hidden="true">
				<span>0</span>
				<span>{t('server.usage.free', { size: size(FREE_GB_PER_MONTH) })}</span>
			</div>
		</div>
		<StatCards
			stats={[
				{ label: t('server.usage.used'), value: known(size) },
				{
					label: t('server.usage.forecast'),
					value: known((gb) => size(current ? monthForecastGb(gb, now) : gb))
				},
				{ label: t('server.usage.cost'), value: known((gb) => dollars(costOfGb(gb))) }
			]}
		/>
		<div class="charts">
			<section>
				<h3>{t('server.usage.eachDay')}</h3>
				<BarChart
					label={t('server.usage.eachDay')}
					bars={daysOfMonth(days, month)}
					span="day"
					say={size}
				/>
			</section>
			<section>
				<h3>{t('server.usage.eachMonth')}</h3>
				<BarChart
					label={t('server.usage.eachMonth')}
					bars={months}
					span="month"
					say={size}
					picked={shown?.from}
				/>
			</section>
		</div>
		<ul>
			<ItemRow
				icon="cameraOff"
				name={t('server.usage.camerasOff')}
				line={t('server.usage.camerasOffHelp')}
			>
				{#snippet state()}{calls &&
						t('server.usage.atGb', { size: number(calls.audioOnlyGb) })}{/snippet}
			</ItemRow>
			<ItemRow
				icon="callRemove"
				name={t('server.usage.callsStop')}
				line={t('server.usage.callsStopHelp', { date: nextMonth })}
			>
				{#snippet state()}{calls &&
						t('server.usage.atGb', { size: number(calls.stopGb) })}{/snippet}
			</ItemRow>
		</ul>
	</div>
</PageSection>

<style>
	.usage {
		display: grid;
		gap: var(--space-4);
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.month {
		justify-self: start;
		margin-block-end: var(--space-3);
	}
	.charts {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr));
		gap: var(--space-4);
	}
	h3 {
		margin: 0;
		font-size: 1rem;
	}
	.marks {
		position: relative;
		block-size: 1.6em;
	}
	.marks span {
		position: absolute;
		transform: translateX(-50%);
	}
	.marks,
	.ends {
		font-size: 0.85rem;
		color: var(--on-surface-muted);
	}
	.bar {
		position: relative;
		block-size: 1.25rem;
		border-radius: 1rem;
		background: var(--surface-raised);
		overflow: hidden;
	}
	.bar span {
		position: absolute;
		inset-block: 0;
	}
	.used {
		inset-inline-start: 0;
		background: var(--heading);
	}
	.mark {
		inline-size: 0.15rem;
		background: var(--on-surface-muted);
	}
	.ends {
		display: flex;
		justify-content: space-between;
		margin-block-start: var(--space-1);
	}
</style>
