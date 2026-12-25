<!--
	What the board asks or offers over the bank's strip, one at a time: the day's Execution, the
	check of the deal, then a couch, chair or table just moved.
-->
<script lang="ts">
	import DealCheckBar from './DealCheckBar.svelte';
	import ExecutionPickBar from './ExecutionPickBar.svelte';
	import type { Grimoire } from './grimoire.svelte.ts';
	import type { PhaseFlow } from './phase-flow.svelte.ts';
	import type { RoomMoves } from './room-moves.svelte.ts';
	import RoomMovedBar from './RoomMovedBar.svelte';
	import type { SeatAsks } from './seat-asks.svelte.ts';

	interface Props {
		grimoire: Grimoire;
		flow: PhaseFlow;
		asks: SeatAsks;
		moves: RoomMoves;
	}

	let { grimoire, flow, asks, moves }: Props = $props();

	const game = $derived(grimoire.game);
	const characters = $derived(grimoire.open.characters);
</script>

{#if flow.picking}<ExecutionPickBar {flow} {game} {characters} />
{:else if asks.checkingDeal}<DealCheckBar {grimoire} />
{:else if moves.last}<RoomMovedBar {moves} {game} {characters} />{/if}
