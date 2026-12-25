<script lang="ts">
	import {
		playerCounts,
		spansAt,
		type CountRule,
		type DealSetup
	} from '#lib/core/data/ruleset/deal-counts.ts';
	import { countsAsSet } from '#lib/core/modes/table-edit.ts';
	import { spanText } from '#lib/features/setup/span-text.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';

	/**
	 * How many of one type are dealt: which way the number is worked out, its numbers, and what
	 * it comes to at every player count. Each change shows at once behind it.
	 */
	interface Props {
		open: boolean;
		type: string;
		/** The type's name for more than one. */
		types: string;
		setup: DealSetup;
		/** The player count How it plays shows, marked. */
		players: number;
		/** Who picks a number within a range; none in a game the app deals itself. */
		host?: string;
		onChange: (rule: CountRule) => void;
	}
	let { open = $bindable(), type, types, setup, players, host, onChange }: Props = $props();

	type Way = CountRule['kind'];

	const rule = $derived(setup.counts?.[type] ?? ({ kind: 'same', count: 0 } as const));
	const { min, max } = $derived(setup);
	const tables = $derived(playerCounts(setup));
	const ways = $derived(
		(['rest', 'same', 'steps', 'share', 'range', 'each'] as const)
			.filter((way) => way !== 'range' || host !== undefined)
			.map((way) => ({
				value: way,
				label: t(`deal-designer.way.${way}`, { host: host ?? '' }),
				about: t(`deal-designer.way.${way}About`)
			}))
	);
	const about = (way: Way) => ways.find((w) => w.value === way)?.about;

	/** A way just picked, starting from what the type is dealt now. */
	function started(way: Way): CountRule {
		const now = countsAsSet(setup, type);
		const least = now[min] ?? 0;
		switch (way) {
			case 'rest':
				return { kind: way };
			case 'same':
				return { kind: way, count: Math.max(1, least) };
			case 'steps':
				return { kind: way, start: least, from: Math.min(max, min + 3), every: 3 };
			case 'share':
				return { kind: way, per: 4 };
			case 'range':
				return { kind: way, min: least, max: least + 1 };
			case 'each':
				return { kind: way, counts: now };
		}
	}
	const shown = (n: number) => spansAt(setup, n)?.[type] ?? { least: 0, most: 0 };
	/** Two numbers to a player count need more room each. */
	const spans = $derived(tables.some((n) => shown(n).least !== shown(n).most));
	const playersText = (count: number) => t('modes.designer.playerCount', { count });
</script>

<Dialog bind:open title={t('deal-designer.howMany', { types })} size="wide">
	<div class="body" data-testid="count-rule">
		<ChoiceGroup
			label={t('deal-designer.howMany', { types })}
			hideLabel
			value={rule.kind}
			options={ways}
			onChange={(way) => onChange(started(way))}
		>
			{#snippet item(option)}
				<span class="way"><b>{option.label}</b><small>{about(option.value)}</small></span>
			{/snippet}
		</ChoiceGroup>
		<div class="numbers" {@attach moreGlow}>
			{#if rule.kind === 'same'}
				<NumberSelect
					label={t('deal-designer.count')}
					{max}
					value={rule.count}
					onchange={(count) => onChange({ ...rule, count })}
				/>
			{:else if rule.kind === 'steps'}
				<NumberSelect
					label={t('deal-designer.start')}
					{max}
					value={rule.start}
					onchange={(start) => onChange({ ...rule, start })}
				/>
				<NumberSelect
					label={t('deal-designer.from')}
					min={min + 1}
					{max}
					value={rule.from}
					format={playersText}
					onchange={(from) => onChange({ ...rule, from })}
				/>
				<NumberSelect
					label={t('deal-designer.every')}
					{max}
					value={rule.every ?? 0}
					format={(n) => (n ? playersText(n) : t('deal-designer.never'))}
					onchange={(n) => onChange({ ...rule, every: n || undefined })}
				/>
				<NumberSelect
					label={t('deal-designer.most')}
					{max}
					value={rule.most ?? 0}
					format={(n) => (n ? String(n) : t('deal-designer.anyNumber'))}
					onchange={(n) => onChange({ ...rule, most: n || undefined })}
				/>
			{:else if rule.kind === 'share'}
				<NumberSelect
					label={t('deal-designer.per')}
					min={1}
					{max}
					value={rule.per}
					format={playersText}
					onchange={(per) => onChange({ ...rule, per })}
				/>
			{:else if rule.kind === 'range'}
				<NumberSelect
					label={t('deal-designer.lowest')}
					max={rule.max}
					value={rule.min}
					onchange={(n) => onChange({ ...rule, min: n })}
				/>
				<NumberSelect
					label={t('deal-designer.highest')}
					min={rule.min}
					{max}
					value={rule.max}
					onchange={(n) => onChange({ ...rule, max: n })}
				/>
			{:else if rule.kind === 'each'}
				{#each tables as n (n)}
					<NumberSelect
						label={playersText(n)}
						max={n}
						value={rule.counts[n] ?? 0}
						onchange={(count) => onChange({ ...rule, counts: { ...rule.counts, [n]: count } })}
					/>
				{/each}
			{/if}
		</div>
		<dl
			class="strip"
			class:spans
			aria-label={t('deal-designer.table')}
			data-testid="count-rule-strip"
		>
			{#each tables as n (n)}
				<div data-current={n === players ? '' : undefined}>
					<!-- eslint-disable-next-line grim/count-badge -- a player count heading its column, as in SetupTable -->
					<dt>{n}</dt>
					<dd>{spanText(shown(n))}</dd>
				</div>
			{/each}
		</dl>
	</div>
	{#snippet actions()}
		<Button variant="accent" onclick={() => (open = false)}>{t('deal-designer.done')}</Button>
	{/snippet}
</Dialog>

<style>
	.body {
		display: grid;
		gap: var(--space-4);
	}
	.body :global(.options) {
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 9.5rem), 1fr));
	}
	.way {
		display: grid;
		gap: 0.15rem;
		text-align: start;
	}
	.way small {
		line-height: calc(1.25 * var(--line-spacing));
	}
	/* As tall for every way, so picking one never moves the strip; a number for each player
	   count scrolls, part of a third row showing there is more. */
	.numbers {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(9.9rem, 1fr));
		align-content: start;
		gap: var(--space-3);
		height: 13rem;
		overflow-y: auto;
	}
	.strip {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(2.4rem, 1fr));
		margin: 0;
		border: 1px solid var(--border); /* px-ok: hairline */
		border-radius: var(--radius-sm);
		background: var(--surface);
		overflow: hidden;
		font-family: var(--font-control);
		font-variant-numeric: tabular-nums;
		text-align: center;
	}
	.spans {
		grid-template-columns: repeat(auto-fit, minmax(3.6rem, 1fr));
	}
	.strip > div {
		padding: var(--space-1) 0;
		box-shadow: 0 0 0 1px var(--border); /* px-ok: hairline */
	}
	.strip > [data-current] {
		background: var(--surface-selected);
	}
	dt {
		color: var(--on-surface-muted);
		font-size: 0.85rem;
	}
	dd {
		margin: 0;
		color: var(--heading);
		font-size: 1.1rem;
		font-weight: 700;
	}
</style>
