<script lang="ts">
	import type { Snippet } from 'svelte';

	/**
	 * The strip along the foot of a table (Trevor, 2027-01-01, picked "A. Along the foot of the
	 * board"): what to do and its one button, over this player's own cards. Given to
	 * TableGameScreen's `hand`. Its cards keep one height, so the table never moves.
	 */
	interface Props {
		/** What a screen reader calls it. */
		name: string;
		/** What to do now: its first child keeps two lines on a phone. */
		label: Snippet;
		action?: Snippet;
		/** The cards, laid out by the width of `strip`, the container they are in. */
		children: Snippet;
		/** Few enough cards to lie beside what to do, on a screen too low for one over the other. */
		few?: boolean;
		testid: string;
	}

	let { name, label, action, children, few = false, testid }: Props = $props();
</script>

<section class="strip" class:few aria-label={name} data-testid={testid}>
	<header>
		<div class="label">{@render label()}</div>
		<div class="action">{@render action?.()}</div>
	</header>
	{@render children()}
</section>

<style>
	.strip {
		display: grid;
		gap: var(--space-2);
		padding: var(--space-2) var(--space-3) var(--space-3);
		border-top: var(--border-width) solid var(--border);
		background: var(--surface);
		container: strip / inline-size;
	}
	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		min-height: var(--tap-target);
	}
	.label {
		min-width: 0;
		font-size: 1.05rem;
	}
	/* Two lines in place on a phone, so the table stays put as what to do gets longer. */
	.label > :global(:first-child) {
		display: grid;
		align-content: center;
		min-height: 2lh;
	}
	.action {
		display: flex;
		flex: none;
		gap: var(--space-2);
	}
	@media (max-height: 30rem) {
		.few {
			grid-template-columns: minmax(0, 1fr) minmax(0, 1.3fr);
			align-items: center;
			padding-block: var(--space-1);
		}
		.few header {
			display: grid;
			justify-content: start;
			gap: var(--space-1);
		}
	}
	@container strip (min-width: 40rem) {
		.label > :global(:first-child) {
			min-height: 1lh;
		}
	}
</style>
