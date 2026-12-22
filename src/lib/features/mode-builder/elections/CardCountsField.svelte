<script lang="ts">
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';

	/** How many of each card; one left at 0 is left out. */
	interface Props {
		label: string;
		cards: readonly { value: string; label: string }[];
		value: Readonly<Record<string, number>>;
		onChange: (value: Record<string, number>) => void;
	}
	let { label, cards, value, onChange }: Props = $props();

	/** As long as a track the Game designer makes. */
	const MOST = 12;

	function change(card: string, count: number) {
		const rest = Object.entries({ ...value, [card]: count }).filter(([, n]) => n > 0);
		onChange(Object.fromEntries(rest));
	}
</script>

<div class="counts" role="group" aria-label={label}>
	{#each cards as card (card.value)}
		<NumberSelect
			label={card.label}
			max={MOST}
			value={value[card.value] ?? 0}
			onchange={(n) => change(card.value, n)}
		/>
	{/each}
</div>

<style>
	.counts {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 9rem), 1fr));
		align-items: end;
		gap: var(--space-3);
	}
</style>
