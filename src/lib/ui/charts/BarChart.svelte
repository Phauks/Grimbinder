<script lang="ts">
	import { intl } from '#lib/i18n/locale.svelte.ts';
	import type { BarSpan, ChartBar } from '#lib/core/stats/chart-bars.ts';

	/**
	 * One number over time, a bar for each few minutes, hour, day, week or month (Trevor, 2026-12-23: the Server
	 * page's "historic data"). The highest bar says its number; pointing at another, or tapping
	 * it, says that one's in the same line above, so nothing moves.
	 */
	interface Props {
		label: string;
		bars: readonly ChartBar[];
		span: BarSpan;
		say: (value: number) => string;
		/** The `from` of a bar to stand out, the others fainter: the month being shown. */
		picked?: string;
	}

	let { label, bars, span, say, picked }: Props = $props();

	let pointed = $state<string>();
	const top = $derived(Math.max(...bars.map((bar) => bar.value)));
	const said = $derived(
		bars.find((bar) => bar.from === pointed) ??
			bars.find((bar) => bar.from === picked) ??
			(top > 0 ? bars.find((bar) => bar.value === top) : undefined)
	);
	const along = $derived(said ? (bars.indexOf(said) + 0.5) / bars.length : 0);

	const date = (day: string, options: Intl.DateTimeFormatOptions) =>
		intl.date(new Date(`${day}T00:00:00Z`), { ...options, timeZone: 'UTC' });
	const short = (day: string) => date(day, { day: 'numeric', month: 'short' });
	/** The time a bar shorter than a day starts, where the device is. */
	const time = (at: string) =>
		intl.date(new Date(at), {
			hour: 'numeric',
			...(span === 'minutes' && { minute: '2-digit' })
		});
	const timed = $derived(span === 'minutes' || span === 'hour');
	const name = (bar: ChartBar) =>
		timed
			? time(bar.from)
			: span === 'month'
				? date(bar.from, { month: 'short', year: 'numeric' })
				: span === 'week'
					? `${short(bar.from)} - ${short(bar.to)}`
					: short(bar.from);
	/** Under every bar where there are few, or about five of them. */
	const step = $derived(bars.length <= 7 ? 1 : Math.ceil(bars.length / 5));
	const tick = (bar: ChartBar) =>
		timed
			? time(bar.from)
			: span === 'month'
				? date(bar.from, { month: 'short' })
				: short(bar.from);
</script>

<figure aria-label={label}>
	<p class="said" aria-hidden="true">
		{#if said}
			<span style:inset-inline-start="{along * 100}%" style:translate="{along * -100}%"
				>{#if pointed}{name(said)} ·
				{/if}<b>{say(said.value)}</b></span
			>
		{/if}
	</p>
	<ol>
		{#each bars as bar (bar.from)}
			<li
				onpointerenter={() => (pointed = bar.from)}
				onpointerleave={(e) => {
					if (e.pointerType === 'mouse') pointed = undefined;
				}}
			>
				<span class="visually-hidden">{name(bar)}: {say(bar.value)}</span>
				<span
					class="bar"
					class:faint={picked !== undefined && picked !== bar.from}
					style:block-size="{top > 0 ? (bar.value / top) * 100 : 0}%"
				></span>
			</li>
		{/each}
	</ol>
	<p class="ticks" aria-hidden="true">
		{#each bars as bar, i (bar.from)}
			{#if i % step === 0}
				{@const place = (i + 0.5) / bars.length}
				<span style:inset-inline-start="{place * 100}%" style:translate="{place * -100}%"
					>{tick(bar)}</span
				>
			{/if}
		{/each}
	</p>
</figure>

<style>
	figure,
	ol,
	p {
		margin: 0;
		padding: 0;
	}
	.said,
	.ticks {
		position: relative;
		block-size: 1.6em;
		font-size: 0.85rem;
		color: var(--on-surface-muted);
	}
	.said span,
	.ticks span {
		position: absolute;
		white-space: nowrap;
	}
	b {
		font-weight: inherit;
		color: var(--on-surface);
	}
	ol {
		display: flex;
		block-size: 6rem;
		border-block-end: 1px solid var(--on-surface-muted);
		list-style: none;
	}
	li {
		position: relative;
		flex: 1;
		display: flex;
		align-items: flex-end;
		justify-content: center;
		/* Half a gap each side: the whole height and width answers to a finger or a mouse. */
		padding-inline: 0.0625rem;
	}
	.bar {
		inline-size: 100%;
		max-inline-size: 2.25rem;
		border-start-start-radius: 0.25rem;
		border-start-end-radius: 0.25rem;
		background: var(--heading);
	}
	.faint {
		opacity: 0.45;
	}
</style>
