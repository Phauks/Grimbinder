<script lang="ts">
	import Button from '#lib/ui/primitives/Button.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import type { NightStep } from '#lib/core/rules/night/night-order.ts';
	import NightProgress from './NightProgress.svelte';
	import { countedPlace, nightProgress } from './night-steps.ts';

	/**
	 * Previous and Next at the foot of the pane's night step, where a sheet's Cancel and Confirm
	 * sit: two matching arrows, no words (Trevor, 2026-11-16). Between them, how far through the
	 * night it is: a thin line, the count small under it (Trevor, 2026-11-17, "D Progress line"),
	 * as plain muted text (Trevor, 2026-11-18, "A Line, plain text"). The count leaves out Dusk
	 * and Dawn, the night's bookends, and shows nothing on them (Trevor, 2026-11-18).
	 */
	interface Props {
		/** Tonight's steps, Dusk to Dawn. */
		steps: readonly NightStep[];
		/** The open step's place in the night, from 0; -1 for a step not in it. */
		index: number;
		go: (by: -1 | 1) => void;
		/** Tonight's Next, which ticks the step and, past the last, shows where the night ends. */
		onNext?: () => void;
		/** Ends tonight, as the bank's End night does: on the last step (Dawn) it takes Next's
		 *  place (Trevor, 2026-11-17: "on the last screen, dawn, change arrow into an end night
		 *  button"). */
		onEndNight?: () => void;
	}

	let { steps, index, go, onNext, onEndNight }: Props = $props();
	const count = $derived(steps.length);
	/** The count leaves out Dusk and Dawn (night-steps.ts `countedPlace`). */
	const counted = $derived(countedPlace(steps, steps[index]));
	const last = $derived(index >= 0 && index === count - 1);
	/** A counted step: Dusk and Dawn, the bookends, have no bar (Trevor, 2026-11-19: "there should
	 *  be no progress bar when on dusk or dawn"). */
	const shown = $derived(counted.place >= 0);
	/** How far the bar is filled (night-steps.ts `nightProgress`). */
	const fill = $derived(nightProgress(steps, index));
</script>

<footer class="foot">
	<IconButton
		icon="back"
		label="Previous step"
		outlined
		disabled={index <= 0}
		onclick={() => go(-1)}
	/>
	<!-- Reserved when not shown, so the arrows never move. -->
	<NightProgress count={counted.place + 1} total={counted.of} {fill} {shown} />
	{#if onEndNight && last}<Button icon="day" data-testid="step-end-night" onclick={onEndNight}
			>End night</Button
		>{:else}<IconButton
			icon="forward"
			label="Next step"
			outlined
			disabled={onNext ? index < 0 : index < 0 || index >= count - 1}
			onclick={() => (onNext ? onNext() : go(1))}
		/>{/if}
</footer>

<style>
	.foot {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
		/* The pane's side inset (StorytellerPane), so the two arrows sit as far in from each
		   side (Trevor, 2026-11-17). */
		margin-inline: var(--pane-gutter, 0rem);
		padding-block: var(--space-2);
		border-top: var(--card-border);
	}
</style>
