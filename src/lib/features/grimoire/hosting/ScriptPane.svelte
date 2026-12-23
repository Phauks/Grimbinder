<script lang="ts">
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import { charactersInPlay } from '#lib/core/model/index.ts';
	import type { BoardPlayerSource } from '#lib/features/grimoire/board-player-source.ts';
	import { dealtSeats } from '#lib/features/modes/players-line.ts';
	import PlayerSheet from '#lib/features/player/PlayerSheet.svelte';
	import { travellersInPlay } from '#lib/features/player/travellers-in-play.ts';
	import { roomHost } from '#lib/features/room/host.svelte.ts';
	import { tableState } from '#lib/features/room/table-state.svelte.ts';

	/**
	 * The script in the Storyteller's pane, to read beside the board (Trevor, 2026-12-22: "Give
	 * storytellers script button?"): the players' own sheet, drawn from the state their phones
	 * get, so the two never differ. The toolbar's Script opens their whole screen.
	 */
	let { source }: { source: BoardPlayerSource } = $props();

	const town = $derived(
		source.watched?.table ??
			tableState(roomHost(), source.game, source.characters, source.layout, source.corner)
	);
</script>

<div class="script" {@attach moreGlow} data-testid="pane-script">
	{#if source.script}
		<PlayerSheet
			view="script"
			script={source.script}
			players={dealtSeats(town.seats).dealt}
			inPlay={charactersInPlay(source.game)}
			travellers={travellersInPlay(town.seats)}
			rules={town.rules}
			ruleCharacters={town.ruleCharacters}
		/>
	{/if}
</div>

<style>
	/* It scrolls on its own; the sheet reaches out into the gutter (PlayerSheet). */
	.script {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		padding-inline: var(--pane-gutter, 0rem);
		padding-bottom: var(--space-3);
		/* Room kept for the scrollbar, so nothing moves as it comes and goes (Trevor, 2026-11-17). */
		scrollbar-gutter: stable;
		overscroll-behavior: contain;
		--sheet-bleed: var(--space-3);
		/* The pane's own top is the sheet's: no space over its first heading, which scrolled off
		   before the heading held still (Trevor, 2026-12-23: "a slight area to scroll above
		   townsfolk"). */
		--sheet-top: 0rem;
	}
</style>
