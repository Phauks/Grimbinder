<script lang="ts">
	import type { Snippet } from 'svelte';
	import TableCall from '#lib/features/voice/TableCall.svelte';

	/**
	 * The screen every secret word game plays on: its pills (the category, the round) above the
	 * phase's own content, one layout for all of them. Inside, `.lead` is a muted line, `.who`
	 * a large one, and `.actions` the buttons at the foot (`.two` for a pair).
	 */
	interface Props {
		pills: readonly string[];
		phase: string;
		testid: string;
		children: Snippet;
	}

	let { pills, phase, testid, children }: Props = $props();
</script>

<div class="play" data-testid={testid} data-phase={phase}>
	<div class="pills">
		{#each pills as pill, i (i)}<span class="pill">{pill}</span>{/each}
	</div>
	<!-- The room's call; a lobby has it with its players. -->
	{#if phase !== 'lobby'}<TableCall />{/if}
	{@render children()}
</div>

<style>
	.play {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		min-height: 70dvh;
	}
	.pills {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
	.pill {
		padding: var(--space-1) var(--space-3);
		border-radius: var(--radius-full);
		background: var(--surface-raised);
		box-shadow: var(--button-ring);
		font-size: 0.9rem;
	}
	.play :global(.lead) {
		margin: 0;
		font-size: 1.1rem;
		color: var(--on-surface-muted);
	}
	.play :global(.who) {
		margin: 0;
		font-size: 1.6rem;
	}
	.play :global(.actions) {
		display: grid;
		margin-top: auto;
	}
	.play :global(.actions.two) {
		grid-template-columns: 1fr 1fr;
		gap: var(--space-2);
	}
</style>
