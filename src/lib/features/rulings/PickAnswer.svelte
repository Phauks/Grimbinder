<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import Combobox from '#lib/ui/primitives/Combobox.svelte';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';

	/**
	 * Choosing one of a question's answers, for whoever is asked and for the Storyteller's own
	 * ruling: a few side by side, more in a drop-down, and a long list found by typing.
	 */
	interface Props {
		label: string;
		picks: readonly string[];
		/** Empty while nothing is chosen. */
		value: string;
		/** How many people gave each answer: shown beside it, and in a drop-down the most first. */
		votes?: (pick: string) => number;
		disabled?: boolean;
		onChange: (pick: string) => void;
	}
	let { label, picks, value, votes, disabled = false, onChange }: Props = $props();

	const SIDE_BY_SIDE = 3;
	const WITHOUT_TYPING = 12;
	const few = $derived(picks.length <= SIDE_BY_SIDE);
	const options = $derived(
		(few || !votes ? picks : [...picks].sort((a, b) => votes(b) - votes(a))).map((pick) => ({
			value: pick,
			label: pick
		}))
	);
</script>

{#snippet item({ value: pick, label: words }: { value: string; label: string })}
	<span class="pick"
		>{words}{#if votes && (few || votes(pick))}<CountBadge count={votes(pick)} />{/if}</span
	>
{/snippet}

{#if few}
	<ChoiceGroup {label} layout="joined" {value} {disabled} {options} {item} {onChange} />
{:else if picks.length <= WITHOUT_TYPING}
	<Select
		{label}
		{value}
		{disabled}
		{options}
		{item}
		placeholder={t('rulings.answer.choose')}
		{onChange}
	/>
{:else}
	<Combobox
		{label}
		{value}
		{disabled}
		{options}
		{item}
		placeholder={t('rulings.answer.choose')}
		{onChange}
	/>
{/if}

<style>
	.pick {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
	}
</style>
