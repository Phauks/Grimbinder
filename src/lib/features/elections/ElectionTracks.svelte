<script lang="ts">
	import type { TableView } from '#lib/core/elections/game.ts';
	import type { ElectionRules } from '#lib/core/elections/rules.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import CardPile from '#lib/ui/cards/CardPile.svelte';
	import ElectionBoards from './ElectionBoards.svelte';
	import { pictureOf } from './election-pictures.ts';
	import FailTrack from './FailTrack.svelte';
	import { PLACE_MAX, placesAcross, tracksSize } from './tracks-size.ts';

	/**
	 * The middle of an election game's table: its boards, with the draw and discard piles at their
	 * sides and the failed votes under them, as large as its box is wide (tracks-size.ts).
	 */
	interface Props {
		rules: ElectionRules;
		table: Pick<TableView, 'quests' | 'enacted' | 'failed' | 'deck' | 'discard'>;
		/** How many play: some tracks' powers go by it. */
		players: number;
		/** Side by side rather than one over the other, where there is more width than height. */
		beside?: boolean;
	}

	let { rules, table, players, beside = false }: Props = $props();

	const tracks = $derived(rules.election.policies?.tracks ?? []);
	const across = $derived(placesAcross(tracksSize(rules, table.quests.length, beside)));
	const back = $derived(pictureOf(rules, 'back'));
</script>

<div class="box">
	<div
		class="tracks"
		class:beside
		class:piles={tracks.length}
		style:--slot="min(calc(100cqi / {across}), {PLACE_MAX}rem)"
		data-testid="election-tracks"
	>
		{#if tracks.length}
			<CardPile
				name={t('elections.draw')}
				count={table.deck}
				picture={back}
				testid="election-deck"
			/>
		{/if}
		<div class="middle">
			<div class="boards"><ElectionBoards {rules} {table} {players} /></div>
			<FailTrack {rules} {table} />
		</div>
		{#if tracks.length}
			<CardPile
				name={t('elections.discards')}
				count={table.discard}
				picture={back}
				testid="election-discards"
			/>
		{/if}
	</div>
</div>

<style>
	.box {
		width: 100%;
		container-type: inline-size;
	}
	.tracks {
		display: grid;
		justify-content: center;
		font-size: 1rem;
	}
	.piles {
		grid-template-columns: var(--slot) auto var(--slot);
		align-items: center;
		gap: calc(var(--slot) * 0.3);
	}
	.middle {
		display: grid;
		justify-items: center;
		gap: var(--space-1);
	}
	.boards {
		display: grid;
		gap: calc(var(--slot) * 0.08);
	}
	.beside .boards {
		grid-auto-flow: column;
	}
</style>
