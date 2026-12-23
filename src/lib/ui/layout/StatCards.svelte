<script lang="ts">
	/**
	 * A row of totals, each a number over its label and an optional share in brackets: History's
	 * summary and the admins' Game history (Trevor, 2026-11-12: one look for both).
	 */
	interface Props {
		stats: readonly { label: string; value: string; share?: string }[];
		testid?: string;
	}

	let { stats, testid }: Props = $props();
</script>

<dl data-testid={testid}>
	{#each stats as stat (stat.label)}
		<div>
			<dt>{stat.label}</dt>
			<dd>
				{stat.value}
				{#if stat.share !== undefined}<span class="share">({stat.share})</span>{/if}
			</dd>
		</div>
	{/each}
</dl>

<style>
	/* Figures on the page with space between them, no box each (Trevor, 2026-12-23). */
	dl {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3) calc(2.5 * var(--u));
		margin: 0;
	}
	/* The figure over its label. */
	dl div {
		display: flex;
		flex-direction: column-reverse;
		justify-content: flex-end;
	}
	dt {
		font-size: 0.85rem;
		color: var(--on-surface-muted);
	}
	dd {
		margin: 0;
		white-space: nowrap;
		font-family: var(--font-heading);
		font-size: 1.75rem;
		line-height: 1.15;
		color: var(--heading);
	}
	.share {
		font-size: 0.6em;
		color: var(--on-surface-muted);
	}
	@media (max-width: 40rem) {
		dl {
			display: grid;
			grid-template-columns: 1fr 1fr;
		}
	}
</style>
