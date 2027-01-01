<script lang="ts">
	import { untrack } from 'svelte';
	import type { Game, SeatId } from '#lib/core/model/index.ts';
	import type { SeatPoint } from '#lib/ui/seating/seat-layout.ts';
	import { roomHost } from '../host.svelte.ts';

	/**
	 * The seats several Storytellers have open (plan M237): says which one is open here, and rings
	 * the others' on the board. Alone, it shows nothing and fetches nothing.
	 */
	interface Props {
		game: Game;
		points: readonly SeatPoint[];
		size: number;
		/** The seat open on this device. */
		opened: SeatId | undefined;
	}
	let { game, points, size, opened }: Props = $props();

	const { storytellers } = roomHost();
	$effect(() => {
		const seat = opened;
		untrack(() => storytellers.opened(seat));
		return () => storytellers.opened(undefined);
	});
</script>

{#if storytellers.together}
	{#await import('./StorytellerRings.svelte') then { default: Rings }}
		<Rings {storytellers} {game} {points} {size} />
	{/await}
{/if}
