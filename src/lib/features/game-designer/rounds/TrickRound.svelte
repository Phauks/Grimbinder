<script lang="ts">
	import { trickDraft } from '#lib/core/trick-games/edit.ts';
	import DealingPiece from '../dealing/DealingPiece.svelte';
	import type { Designer } from '../designer.svelte.ts';
	import { changeTrick } from './round-games.ts';
	import { roundOf } from './round-screens.ts';
	import RoundScreens from './RoundScreens.svelte';
	import { PLAY_SETTINGS } from './trick-settings.ts';
	import TrickSetting from './TrickSetting.svelte';

	/** A trick-taking game's round: the deal and passing, the tricks, and the points. */
	let { designer }: { designer: Designer } = $props();

	/** The fewest and the most who can play (`read-trick.ts`). */
	const LEAST = 2;
	const MOST = 10;
	const game = $derived(trickDraft(designer.gameParts));

	type Setting = { of: string; names: readonly string[] };
	const SETTINGS: Readonly<Record<string, readonly Setting[]>> = {
		deal: [
			{ of: 'game', names: ['pass'] },
			{ of: 'game.lead', names: ['by', 'card'] }
		],
		play: [{ of: 'game.play', names: PLAY_SETTINGS }],
		points: [
			{ of: 'game.points', names: ['suits', 'cards', 'trick', 'none', 'double', 'pairs', 'all'] },
			{ of: 'game.end', names: ['wins', 'rounds', 'points', 'clean'] }
		]
	};
</script>

<DealingPiece
	{designer}
	setup={game.setup}
	game={{ alignments: [], types: [] }}
	least={LEAST}
	most={MOST}
	onPlayers={(min, max) =>
		changeTrick(designer, (g) => ({ ...g, setup: { ...g.setup, min, max } }))}
/>
<RoundScreens {designer} screens={roundOf({ kind: 'trick', game }).screens}>
	{#snippet settings(screen)}
		{#each SETTINGS[screen] ?? [] as { of, names } (of)}
			{#each names as name (name)}
				<TrickSetting {designer} {of} at={of.split('.')} {name} />
			{/each}
		{/each}
	{/snippet}
</RoundScreens>
