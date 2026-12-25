<script lang="ts">
	/**
	 * Words laid out for the whole table to see: Imposter's word grid, each word with its
	 * place (A1 to D4), and Out of Place's list of every place.
	 */
	interface Props {
		words: readonly string[];
		label: string;
		columns?: number;
		/** Mark each word with its column letter and row number. */
		placed?: boolean;
		/** In the middle of a wide table: larger words, centred. */
		large?: boolean;
		testid?: string;
		/** Tapping a word picks it. */
		onpick?: (word: string) => void;
		picked?: string;
	}

	let {
		words,
		label,
		columns = 4,
		placed = false,
		large = false,
		testid,
		onpick,
		picked
	}: Props = $props();
</script>

{#snippet cell(word: string, i: number)}
	{#if placed}<span class="n">{'ABCDEFGH'[i % columns]}{Math.floor(i / columns) + 1}</span
		>{/if}{word}
{/snippet}

<ol class="grid" class:large aria-label={label} data-testid={testid} style:--columns={columns}>
	{#each words as word, i (i)}
		<li class:picked={onpick && word === picked}>
			{#if onpick}
				<button type="button" aria-pressed={word === picked} onclick={() => onpick(word)}
					>{@render cell(word, i)}</button
				>
			{:else}{@render cell(word, i)}{/if}
		</li>
	{/each}
</ol>

<style>
	.grid {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(var(--columns), 1fr);
		gap: var(--space-1);
	}
	li {
		display: grid;
		padding: var(--space-1);
		border-radius: var(--radius-md);
		background: var(--surface-raised);
		font-size: 0.85rem;
		overflow-wrap: anywhere;
	}
	li:has(button) {
		padding: 0;
	}
	button {
		display: grid;
		align-content: center;
		min-height: var(--tap-target);
		padding: var(--space-1);
		border: 0;
		border-radius: inherit;
		background: none;
		color: inherit;
		font: inherit;
		text-align: inherit;
	}
	.picked {
		background: var(--accent);
		color: var(--on-accent);
	}
	.picked .n {
		color: inherit;
	}
	.large {
		width: 100%;
		max-width: 36rem;
		text-align: center;
	}
	@container middle (min-width: 30rem) {
		.large li {
			padding: var(--space-2);
			font-size: 1.05rem;
		}
	}
	.n {
		font-size: 0.7rem;
		color: var(--on-surface-muted);
	}
</style>
