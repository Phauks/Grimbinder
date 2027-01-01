<!--
	Something the board asks of the seats, over the bank's strip of tokens and nothing else, so no
	seat is covered: the day's Execution (ExecutionPickBar) and the check of the deal
	(DealCheckBar); or what it offers after a couch is moved (RoomMovedBar). The bank's own button stays
	beside it, as its main action. Escape leaves it.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		/** The group's accessible name. */
		label: string;
		testid: string;
		onCancel: () => void;
		/** One line on the strip's top edge, where the captions sit. */
		question?: Snippet;
		children: Snippet;
	}

	let { label, testid, onCancel, question, children }: Props = $props();
</script>

<svelte:window
	onkeydown={(event) => {
		if (event.key !== 'Escape' || event.defaultPrevented) return;
		event.preventDefault();
		onCancel();
	}}
/>

<div class="ask" data-bank-ask role="group" aria-label={label} data-testid={testid}>
	{#if question}<p class="question" role="status" data-testid="{testid}-question">
			{@render question()}
		</p>{/if}
	{@render children()}
</div>

<style>
	/* The strip of tokens only: the bank's button stays beside it. */
	.ask {
		position: absolute;
		inset: 0 var(--run-w, 5.5rem) 0 0;
		z-index: var(--z-raised);
		display: flex;
		align-items: center;
		gap: var(--space-2);
		padding: var(--space-1) calc(0.75 * var(--u));
		/* Its actions drop their icons when the strip is narrow (DealCheckBar). */
		container: bank-ask / inline-size;
		border-start-start-radius: inherit;
		border-end-start-radius: inherit;
	}
	/* Its answers are filled, so no words sit on the grain. */
	.ask :global(:is(.chip, .button):not([aria-pressed='true'], [data-variant='accent'])) {
		background: var(--surface);
	}
	.ask :global(:is(.chip, .button):not([aria-pressed='true'], [data-variant='accent']):hover) {
		background: var(--surface-selected);
	}
	/* The strip's tokens, captions and handle bar go while it asks: its question is on that edge,
	   and the tray's leather shows behind its answers. */
	:global([data-tray]:has([data-bank-ask]) :is(.row, .caption, .grab, .bar)) {
		visibility: hidden;
	}
	/* On the strip's top edge, as its captions are; one line, so nothing moves (no reflow). */
	.question {
		position: absolute;
		top: 0;
		left: var(--space-2);
		right: var(--space-2);
		z-index: var(--z-raised);
		display: flex;
		align-items: center;
		gap: var(--space-1);
		width: fit-content;
		max-width: calc(100% - 2 * var(--space-2));
		margin: 0;
		padding: 0 var(--space-2);
		overflow: hidden;
		border: 1px solid var(--label-edge);
		border-radius: calc(0.15 * var(--u));
		background: var(--label-paper);
		color: var(--label-ink);
		font-size: 0.8rem;
		white-space: nowrap;
		transform: translateY(-50%);
	}
</style>
