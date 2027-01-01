<script lang="ts">
	import type { BankRun } from './bank-run.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';

	/**
	 * The reminder bank's run button, at its right end (Trevor, 2026-10-18): the game's next
	 * phase (Set up, Start game, End night, End day, or Run night to pick a stopped
	 * walk-through up). Always there, so the bank never moves. `hint`: a count; each rise
	 * lights it up for a moment.
	 */
	interface Props {
		run: BankRun;
	}

	let { run }: Props = $props();

	// ── End night lights up when Next is tapped past the last step ──
	let hinting = $state(false);
	$effect(() => {
		if (!run?.hint) return;
		// Off for a frame first, so a second tap starts the pulse again.
		hinting = false;
		let off: ReturnType<typeof setTimeout> | undefined;
		const on = requestAnimationFrame(() => {
			hinting = true;
			off = setTimeout(() => (hinting = false), 2000);
		});
		return () => {
			cancelAnimationFrame(on);
			clearTimeout(off);
		};
	});
</script>

<!-- Rounded on the right like the box. -->
<button
	type="button"
	class="run"
	aria-label={run.label}
	data-hint={hinting ? '' : undefined}
	disabled={run.disabled}
	onclick={run.onclick}
>
	<Icon name={run.icon} />
	<span data-tight>{run.text}</span>
</button>

<style>
	.run {
		flex: none;
		align-self: stretch;
		display: grid;
		place-items: center;
		align-content: center;
		gap: var(--space-1);
		/* Set in from the tray's gold line, which runs round it. */
		--run-inset: calc(0.55 * var(--u));
		margin: var(--run-inset);
		margin-inline-start: 0;
		width: calc(var(--run-w, 5.5rem) - var(--run-inset));
		padding: 0 var(--space-1);
		border: 0;
		border-radius: calc(0.3 * var(--u));
		background: linear-gradient(var(--leather-brass), var(--leather-brass-low));
		/* The buttons' edge, so it never blends into the bank (Trevor, 2026-10-22). */
		box-shadow:
			var(--button-shine),
			inset 0 0 0 1px var(--leather-brass-edge),
			0 calc(0.12 * var(--u)) calc(0.25 * var(--u)) var(--leather-shade);
		color: var(--on-leather-brass);
		font: 600 0.8rem var(--font-control);
		cursor: pointer;
	}
	.run :global(svg) {
		width: 1.6em;
		height: 1.6em;
	}
	/* Next past the last step points here (Trevor, 2026-10-19): a ring that pulses, or just
	   shows with animations off (the duration tokens are 0ms then). An inset ring on the
	   cell's own edge, so it follows its rounded corners (Trevor, 2026-10-20: it sat in from
	   the edges). */
	.run[data-hint] {
		box-shadow: inset 0 0 0 0.2rem var(--on-leather-brass);
		animation: end-hint var(--duration-slow) ease-in-out 4 alternate;
	}
	@keyframes end-hint {
		to {
			box-shadow: inset 0 0 0 0.2rem transparent;
		}
	}
	.run:disabled {
		background: var(--surface);
		box-shadow: inset 0 0 0 1px var(--button-edge);
		color: var(--on-surface-muted);
		cursor: default;
	}
</style>
