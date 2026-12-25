<script lang="ts">
	import Placeholder from '#lib/ui/primitives/Placeholder.svelte';

	/**
	 * The shape of a list of `ItemRow`s that is still loading: an icon, a name and a line of
	 * facts for each, as tall as the rows that take their place.
	 */
	interface Props {
		/** What is loading, for screen readers. */
		label: string;
		rows?: number;
	}
	let { label, rows = 3 }: Props = $props();

	/** Uneven, as names are. */
	const WIDTHS = [
		['38%', '56%'],
		['52%', '44%'],
		['30%', '62%'],
		['46%', '50%']
	];
</script>

<p class="visually-hidden" role="status">{label}</p>
<div class="rows" aria-hidden="true">
	{#each { length: rows }, i (i)}
		{@const [name, line] = WIDTHS[i % WIDTHS.length]}
		<div class="row">
			<Placeholder width="1.6rem" lines={1} />
			<span class="what">
				<span><Placeholder width={name} /></span>
				<span class="line"><Placeholder width={line} /></span>
			</span>
		</div>
	{/each}
</div>

<style>
	.row {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		align-items: center;
		gap: var(--space-3);
		min-height: var(--tap-target);
		padding-block: var(--space-2);
		border-bottom: var(--card-border);
	}
	.what {
		display: grid;
		line-height: calc(1.3 * var(--line-spacing));
	}
	.line {
		font-size: 0.9em;
	}
</style>
