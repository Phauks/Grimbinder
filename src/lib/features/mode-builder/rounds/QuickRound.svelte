<script lang="ts">
	import type { QuickParts } from '#lib/core/data/ruleset/read-quick.ts';
	import { quickDraft, withQuickList } from '#lib/core/word-games/quick-edit.ts';
	import ClockInputs from '#lib/features/one-night/ClockInputs.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import type { Designer } from '../designer.svelte.ts';
	import DealingPiece from '../dealing/DealingPiece.svelte';
	import ListChoice from './ListChoice.svelte';
	import { MOST_PLAYERS, changeQuick } from './round-games.ts';
	import { roundOf } from './round-screens.ts';
	import RoundScreens from './RoundScreens.svelte';

	/** A quick guessing game's round: each player's turn, then the words they got. */
	let { designer }: { designer: Designer } = $props();

	/** The fewest who can play (`read-quick.ts`). */
	const LEAST = 2;

	const game = $derived(quickDraft(designer.gameParts));
	const change = (to: (g: QuickParts) => QuickParts) => changeQuick(designer, to);
</script>

<DealingPiece
	{designer}
	setup={game.setup}
	game={{ alignments: [], types: [] }}
	least={LEAST}
	most={MOST_PLAYERS}
	onPlayers={(min, max) => change((g) => ({ ...g, setup: { ...g.setup, min, max } }))}
/>
<RoundScreens {designer} screens={roundOf({ kind: 'quick', game }).screens}>
	{#snippet settings(screen)}
		{#if screen === 'turn'}
			<ListChoice
				value={game.words.list}
				onChange={(list) => change((g) => withQuickList(g, list))}
			/>
			<ClockInputs
				seconds={game.turns.seconds}
				onChange={(seconds) => change((g) => ({ ...g, turns: { ...g.turns, seconds } }))}
			/>
		{:else}
			<NoneState icon="settings" text={t('none.settings')} />
		{/if}
	{/snippet}
</RoundScreens>
