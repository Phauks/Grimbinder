<script lang="ts">
	import type { Designer } from '../designer.svelte.ts';
	import ElectionFlow from '../elections/ElectionFlow.svelte';
	import NightFlow from '../one-night/NightFlow.svelte';
	import WordFlow from '../word-games/WordFlow.svelte';

	/**
	 * How it plays for a game the app runs itself, whichever kind it is: each kind draws its own
	 * flowchart from the file (`GameFlow` draws a game on the board).
	 */
	interface Props {
		designer: Designer;
		current?: string;
		/** Goes to an editor section (`game.vote`). */
		onPick: (path: string) => void;
		/** The editor's sections. */
		places: ReadonlySet<string>;
		/** The step whose page is open; none, the chart. */
		open?: string;
		/** The parts the test in view plays through, and those where a test fails (M100). */
		tested?: ReadonlySet<string>;
		failed?: ReadonlySet<string>;
		/** How the game's tests went, over the chart. */
		testsLine?: { text: string; names?: string; failing?: boolean };
	}
	let {
		designer,
		current,
		onPick,
		places,
		open = $bindable(),
		tested,
		failed,
		testsLine
	}: Props = $props();

	const shared = $derived({
		chosen: designer.players,
		onPlayers: (players: number) => (designer.players = players),
		current,
		tested,
		failed,
		lines: testsLine && [
			{
				id: 'tests',
				icon: testsLine.failing ? ('warning' as const) : ('check' as const),
				...testsLine
			}
		]
	});
</script>

{#if designer.tableKind?.id === 'election'}
	<ElectionFlow game={designer.electionParts} {...shared} bind:open {onPick} {places} />
{:else if designer.tableKind?.id === 'word'}
	<WordFlow game={designer.wordParts} {...shared} onPick={(part) => onPick(`game.${part}`)} />
{:else}
	<NightFlow game={designer.nightParts} {...shared} bind:open {onPick} {places} />
{/if}
