<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';

	/** Cards in order, the same one as often as it comes: the top of a deck, or what a team plays. */
	interface Props {
		label: string;
		cards: readonly { value: string; label: string }[];
		value: readonly string[];
		onChange: (value: string[]) => void;
	}
	let { label, cards, value, onChange }: Props = $props();
</script>

<div class="cards" role="group" aria-label={label}>
	<span>{label}</span>
	{#each value as card, i (i)}
		<div class="card">
			<Select
				label={t('election-designer.cardAt', { number: i + 1 })}
				hideLabel
				value={card}
				options={[...cards]}
				onChange={(v) => onChange(value.with(i, v))}
			/>
			<DeleteButton
				label={t('election-designer.removeCardAt', { number: i + 1 })}
				disabled={value.length < 2}
				onclick={() => onChange(value.toSpliced(i, 1))}
			/>
		</div>
	{/each}
	<div>
		<Button
			variant="field"
			icon="add"
			disabled={!cards.length}
			onclick={() => onChange([...value, value.at(-1) ?? cards[0]!.value])}
		>
			{t('election-designer.addCard')}
		</Button>
	</div>
</div>

<style>
	.cards {
		display: grid;
		gap: var(--space-1);
	}
	.card {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--space-1);
	}
</style>
