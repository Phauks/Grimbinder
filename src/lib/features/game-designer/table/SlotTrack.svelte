<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { TeamTone } from '#lib/core/data/character-type.ts';

	/**
	 * One row of the game's board on the Game designer, drawn as players see it, each space a
	 * button that picks it to change (Trevor picked "Edit on the game's own tracks",
	 * 2026-12-22): a card's track, the quests, or the roles in the order they wake. A phone shows
	 * three spaces to a line.
	 */
	interface Props {
		title: string;
		/** Its team's colour. */
		tone?: TeamTone;
		count: number;
		/** The space being changed, from 0; none when it is on another row. */
		picked?: number;
		onPick: (space: number) => void;
		/** A setting for the whole row, beside its title. */
		head?: Snippet;
		/** What one space shows. */
		slot: Snippet<[number]>;
		/**
		 * Quests are round; cards take as many lines as they need, faces show a whole card and
		 * tokens a small one, screens a player's phone, and names are words alone.
		 */
		shape?: 'track' | 'round' | 'cards' | 'faces' | 'tokens' | 'screens' | 'names';
		testid: string;
	}
	let { title, tone, count, picked, onPick, head, slot, shape = 'track', testid }: Props = $props();
</script>

<div
	class="track"
	data-shape={shape}
	data-team={tone}
	role="group"
	aria-label={title}
	data-testid={testid}
>
	<div class="top">
		<b class="tone">{title}</b>
		{@render head?.()}
	</div>
	<div class="slots" style:--slots={count}>
		{#each { length: count }, i (i)}
			<button type="button" class="slot" aria-pressed={picked === i} onclick={() => onPick(i)}>
				{@render slot(i)}
			</button>
		{/each}
	</div>
</div>

<style>
	.track {
		container-type: inline-size;
		border: 0.08rem solid var(--on-surface-muted);
		border-radius: var(--radius-md);
		padding: var(--space-2);
		background: var(--surface);
	}
	.track[data-team='good'] {
		--team-text: var(--good-text);
	}
	.track[data-team='evil'] {
		--team-text: var(--evil-text);
	}
	.track :global(.tone) {
		color: var(--team-text, inherit);
	}
	.top {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
		min-height: var(--tap-target);
		margin-bottom: var(--space-2);
	}
	.slots {
		display: grid;
		grid-template-columns: repeat(min(var(--slots), 10), minmax(0, 1fr));
		gap: 0.4rem;
	}
	.slot {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 0.25rem;
		min-height: 6.5rem;
		padding: 0.25rem;
		border: 0.08rem dashed var(--on-surface-muted);
		border-radius: var(--radius-sm);
		background: none;
		color: var(--on-surface);
		font: inherit;
		font-size: 0.82rem;
		line-height: calc(1.2 * var(--line-spacing));
		text-align: center;
		overflow-wrap: anywhere;
		cursor: pointer;
	}
	/* An outline, so picking a space never changes its size. */
	.slot[aria-pressed='true'] {
		border-color: transparent;
		outline: 0.15rem solid var(--accent);
		outline-offset: -0.08rem;
	}
	.slot:focus-visible {
		outline: 0.2rem solid var(--focus);
	}
	.slot :global(small),
	.slot :global(.number) {
		color: var(--on-surface-muted);
	}
	[data-shape='round'] .slots {
		grid-template-columns: repeat(auto-fill, minmax(5.5rem, 1fr));
	}
	[data-shape='cards'] .slots {
		grid-template-columns: repeat(auto-fill, minmax(6.6rem, 1fr));
	}
	[data-shape='faces'] .slots {
		grid-template-columns: repeat(auto-fill, minmax(10rem, 1fr));
	}
	[data-shape='tokens'] .slots {
		grid-template-columns: repeat(auto-fill, minmax(8rem, 1fr));
	}
	[data-shape='screens'] .slots {
		grid-template-columns: repeat(auto-fit, minmax(7.4rem, 1fr));
	}
	[data-shape='names'] .slots {
		grid-template-columns: repeat(auto-fill, minmax(8rem, 1fr));
	}
	[data-shape='names'] .slot {
		min-height: 3.4rem;
	}
	[data-shape='screens'] .slot,
	[data-shape='cards'] .slot,
	[data-shape='faces'] .slot {
		justify-content: start;
		padding: 0.4rem 0.3rem;
	}
	[data-shape='round'] .slot {
		aspect-ratio: 1;
		min-height: 0;
		border-radius: 50%;
	}
	@container (max-width: 34rem) {
		.slots,
		.track[data-shape] .slots {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
		.slot {
			min-height: 5rem;
		}
		.track[data-shape='screens'] .slots,
		.track[data-shape='names'] .slots,
		.track[data-shape='faces'] .slots {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
</style>
