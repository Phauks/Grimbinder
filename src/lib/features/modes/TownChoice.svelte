<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';

	/** One of a game's towns: both side by side with two, a drop-down with more. */
	interface Props {
		label: string;
		hideLabel?: boolean;
		/** From 0. */
		town: number;
		count: number;
		onChange: (town: number) => void;
	}
	let { label, hideLabel, town, count, onChange }: Props = $props();

	const options = $derived(
		Array.from({ length: count }, (_, i) => ({
			value: String(i),
			label: t('modes.towns.town', { number: i + 1 })
		}))
	);
	const choose = (value: string) => onChange(Number(value));
</script>

{#if count > 2}
	<Select {label} {hideLabel} {options} value={String(town)} onChange={choose} />
{:else}
	<div>
		<ChoiceGroup
			{label}
			{hideLabel}
			layout="joined"
			{options}
			value={String(town)}
			onChange={choose}
		/>
	</div>
{/if}

<style>
	div {
		white-space: nowrap;
	}
</style>
