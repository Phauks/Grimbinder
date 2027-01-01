<script lang="ts">
	import type { Game } from '#lib/core/model/index.ts';
	import type { SeatPoint } from '#lib/ui/seating/seat-layout.ts';
	import type { HostStorytellers } from './host-storytellers.svelte.ts';
	import { storytellerColour } from './storyteller-colour.ts';

	/**
	 * The seat each other Storyteller has open, ringed in their colour with their name on it
	 * (plan M237, mockup 06). It is only looked at: presses go to the seat under it.
	 */
	interface Props {
		storytellers: HostStorytellers;
		game: Game;
		/** Each seat's place, in seating order (percent of the board). */
		points: readonly SeatPoint[];
		/** A seat's token, in px. */
		size: number;
	}
	let { storytellers, game, points, size }: Props = $props();

	const rings = $derived(
		storytellers.others.flatMap((one) => {
			const point = points[game.seating.findIndex((seatId) => seatId === one.at)];
			return one.at && point ? [{ one, point }] : [];
		})
	);
	/** The names of two on the same seat go one above the other. */
	const above = (k: number) =>
		rings.slice(0, k).filter(({ one }) => one.at === rings[k].one.at).length;
</script>

{#each rings as { one, point }, k (one.id)}
	<div
		class="ring person-colour"
		data-testid="storyteller-ring"
		data-seat={game.seating.findIndex((seatId) => seatId === one.at) + 1}
		style:--name-colour={storytellerColour(one, storytellers.list)}
		style:--size="{size}px"
		style:--above={above(k)}
		style:left="{point.x}%"
		style:top="{point.y}%"
	>
		{#if one.name}<span class="name">{one.name}</span>{/if}
	</div>
{/each}

<style>
	.ring {
		position: absolute;
		z-index: var(--z-above-2);
		box-sizing: border-box;
		width: calc(var(--size) * 1.12 + var(--above) * 0.6rem);
		height: calc(var(--size) * 1.12 + var(--above) * 0.6rem);
		translate: -50% -50%;
		border: 0.25rem solid var(--person-colour);
		border-radius: 50%;
		box-shadow: 0 0 1rem var(--person-colour);
		pointer-events: none;
	}
	.name {
		position: absolute;
		inset-block-end: calc(100% - 0.6em + var(--above) * 1.3em);
		left: 50%;
		translate: -50% 0;
		max-width: 8em;
		padding: 0.25em 0.6em;
		overflow: hidden;
		border-radius: var(--radius-full);
		background: var(--person-colour);
		color: var(--on-person-colour);
		font-size: 0.8rem;
		font-weight: 700;
		line-height: 1;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>
