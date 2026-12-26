<script lang="ts">
	import type { PlanMark } from '#lib/core/profile/plan-mark.ts';
	import { planMarkLabel } from './plan-mark-label.ts';

	/**
	 * That someone supports the app or has Pro, in a list or a heading (Trevor, 2026-12-25): the
	 * band over their seat (PlanMarkBand) as a small gold label. Always beside the name's own pill,
	 * never in it, so nothing anyone types can look like it.
	 */
	let { mark }: { mark?: PlanMark } = $props();
</script>

{#if mark}<span class="plan-mark" data-testid="plan-mark">{planMarkLabel(mark)}</span>{/if}

<style>
	.plan-mark {
		flex: none;
		padding: 0.15em 0.6em;
		border-radius: var(--radius-full);
		background: var(--plan-mark);
		color: var(--on-plan-mark);
		font-size: 0.75rem;
		font-weight: 700;
		line-height: calc(1.2 * var(--line-spacing));
		white-space: nowrap;
	}
</style>
