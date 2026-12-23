<script lang="ts" module>
	export interface ReceiptLine {
		label: string;
		amount: string;
	}
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		lines: readonly ReceiptLine[];
		/** The sum of them all, in large type. */
		total: ReceiptLine;
		/** Between the lines and the total: a part that can be chosen, with sums of its own. */
		children?: Snippet;
	}
	let { lines, total, children }: Props = $props();
</script>

<!-- What a payment is made of, one amount a line, so each adds up to the total (Trevor,
     2026-12-22: "Show math when calculation as well", B: each part on its own line). -->
<div class="receipt">
	<div class="lines">
		{#each lines as { label, amount } (label)}
			<div class="line"><span>{label}</span><span class="money">{amount}</span></div>
		{/each}
	</div>
	{#if children}<div class="part">{@render children()}</div>{/if}
	<div class="line total" data-testid="receipt-total">
		<span>{total.label}</span><span class="money">{total.amount}</span>
	</div>
</div>

<style>
	.receipt {
		padding-inline: var(--space-4);
		border: var(--card-border);
		border-radius: var(--card-radius);
		background: var(--card-background);
	}
	.lines {
		padding-block: var(--space-2);
	}
	.line {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--space-3);
		padding-block: var(--space-1);
	}
	.part {
		padding-block: var(--space-1) var(--space-2);
		border-block-start: var(--card-border);
	}
	.total {
		padding-block: var(--space-2);
		border-block-start: var(--card-border);
		font-weight: 700;
		color: var(--heading);
	}
	.total .money {
		font-size: 1.5rem;
	}
	.money {
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
</style>
