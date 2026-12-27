<script lang="ts">
	import { LENGTH_UNITS, type LengthUnit, type RewardLength } from '#lib/core/promo/rewards.ts';
	import { monthsAfter } from '#lib/core/payments/refunds.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import DateField from '#lib/ui/primitives/DateField.svelte';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import { dayOf, endOfDay } from './code-draft.ts';

	/** How long something from a code lasts: so many days, weeks or months, until a date, or for good. */
	interface Props {
		value: RewardLength;
		onChange: (value: RewardLength) => void;
	}
	let { value, onChange }: Props = $props();

	const unit = $derived(!value ? 'good' : 'until' in value ? 'until' : value.unit);
	const n = $derived(value && 'n' in value ? value.n : 1);

	function setUnit(next: LengthUnit | 'until' | 'good'): void {
		if (next === 'good') onChange(null);
		else if (next === 'until') {
			onChange({ until: endOfDay(dayOf(monthsAfter(Date.now(), 1))) });
		} else onChange({ n, unit: next });
	}
</script>

<div class="pair">
	{#if value && 'until' in value}
		<DateField
			label={t('codes.howLong')}
			value={dayOf(value.until)}
			min={dayOf(Date.now())}
			onChange={(day) => day && onChange({ until: endOfDay(day) })}
		/>
	{:else}
		<NumberSelect
			label={t('codes.howLong')}
			value={n}
			min={1}
			max={100}
			disabled={!value}
			onchange={(next) => value && 'unit' in value && onChange({ n: next, unit: value.unit })}
		/>
	{/if}
	<Select
		label={t('codes.unit')}
		value={unit}
		options={([...LENGTH_UNITS, 'until', 'good'] as const).map((each) => ({
			value: each,
			label: t(`codes.unit.${each}`)
		}))}
		onChange={setUnit}
	/>
</div>

<style>
	.pair {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--space-3);
		align-items: end;
	}
</style>
