<script lang="ts">
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';

	/**
	 * How far through the night it is, at the foot of the Night tab: a thin line, the count small
	 * under it (Trevor, 2026-11-17, "D Progress line"). An open step's place (StepFoot), or how
	 * many of the checklist's steps are ticked (NightChecklist).
	 */
	interface Props {
		count: number;
		total: number;
		/** How far the line is filled, from 0 to 1. */
		fill: number;
		/** Its room is kept when not shown, so nothing beside it moves. */
		shown?: boolean;
	}

	let { count, total, fill, shown = true }: Props = $props();
</script>

<span class="progress" aria-hidden={!shown} data-hidden={!shown || undefined}
	><span class="track" data-testid="step-progress"
		><span class="done" style:inline-size="{fill * 100}%"></span></span
	><span class="step-of"
		>{#if shown}<CountBadge {count} {total} plain testid="step-count" />{/if}</span
	></span
>

<style>
	.progress {
		display: grid;
		flex: 1;
		justify-items: center;
		gap: var(--space-1);
		min-width: 0;
		padding-inline: var(--space-2);
	}
	.progress[data-hidden] {
		visibility: hidden;
	}
	.track {
		position: relative;
		overflow: hidden;
		inline-size: 100%;
		block-size: 0.35rem;
		border-radius: var(--radius-full);
		background: var(--surface-selected);
	}
	.done {
		position: absolute;
		inset-block: 0;
		inset-inline-start: 0;
		background: var(--heading);
	}
	/* The badge's height kept on a step not in tonight's list, so nothing moves. */
	.step-of {
		display: flex;
		justify-content: center;
		min-block-size: 1.6em;
		font-size: 0.8rem;
	}
</style>
