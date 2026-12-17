<script lang="ts">
	import type { LoadedScript } from '#lib/core/data/index.ts';
	import type { PublicRule, PublicSeat } from '#lib/core/sync/public-projection.ts';
	import type { PlayerGrimTown } from './player-grim-town.ts';
	import PlayerGrim from './PlayerGrim.svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import CallPanel from '#lib/features/voice/CallPanel.svelte';
	import SpotlightFace from '#lib/features/voice/SpotlightFace.svelte';
	import type { VoiceCall } from '#lib/features/voice/voice-call.svelte.ts';
	import PlayerNotes from './PlayerNotes.svelte';
	import PlayerScriptTabs from './PlayerScriptTabs.svelte';
	import type { TravellerInPlay } from './travellers-in-play.ts';

	/**
	 * The player screen's tabs, Script, Night, Grim and Notes, set up once: /play renders it, and
	 * so does the Storyteller's player view (the board's Script, the grim cover's Player view).
	 * Every choice about how a tab looks is made here, never by either host (Trevor, 2026-10-28:
	 * "It should be the same feature!!!!"), so a new player feature shows on both sides.
	 */
	interface Props {
		script: LoadedScript;
		/** Seats at the table; highlights that column of the Players breakdown. */
		players?: number;
		/** Characters on seats, in a game: Travellers start closed when none plays. */
		inPlay?: readonly string[];
		travellers?: readonly TravellerInPlay[];
		rules?: readonly PublicRule[];
		ruleCharacters?: readonly string[];
		/** The town as the table knows it, from the Storyteller's board; a phone reads its room. */
		town?: PlayerGrimTown & { guessKey: string };
		/** Where the notes are kept (`scriptKey`, `saved:<id>`, `game:<key>` or the cover's). */
		notesKey: string | undefined;
		tab?: string;
		/**
		 * This phone's call in its room (online play): while the Storyteller has it on, its
		 * camera tiles sit above the board on a phone and beside it on a wider screen (Trevor,
		 * 2026-12-17: the mockup's tiles, "Build as mocked"). The Storyteller's player view has none.
		 */
		call?: VoiceCall;
	}

	let {
		script,
		players,
		inPlay,
		travellers,
		rules,
		ruleCharacters,
		town,
		notesKey,
		tab = $bindable('script'),
		call
	}: Props = $props();

	/** Wide enough for a column of tiles beside the board, as the mockup's laptop has it. */
	const beside = new MediaQuery('min-width: 60rem', false);
	const calling = $derived(call?.on === true);

	const notesTown = $derived<{ seats: readonly PublicSeat[]; guessKey: string } | undefined>(
		town && { seats: town.seats, guessKey: town.guessKey }
	);
</script>

<PlayerScriptTabs {script} {players} {inPlay} {travellers} {rules} {ruleCharacters} bind:tab>
	{#snippet grim()}
		<!-- No box of their own until a call is on, so the board is as it always was. -->
		<div class="with-call" class:calling class:beside={calling && beside.current}>
			{#if call && calling}
				<div class="call-slot">
					<CallPanel {call} layout={beside.current ? 'column' : 'strip'} />
				</div>
			{/if}
			<div class="board-slot">
				<PlayerGrim {script} {town} localKey={notesKey} fullScreen />
				{#if call && calling && !beside.current}<SpotlightFace {call} />{/if}
			</div>
		</div>
	{/snippet}
	{#snippet notes()}<PlayerNotes {notesKey} town={notesTown} />{/snippet}
</PlayerScriptTabs>

<style>
	.with-call:not(.calling),
	.with-call:not(.calling) > .board-slot {
		display: contents;
	}
	.with-call.calling {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}
	.board-slot {
		position: relative;
		min-inline-size: 0;
	}
	/* Beside the board: the tiles' column on the right, the board takes the rest. */
	.with-call.beside {
		flex-direction: row-reverse;
		align-items: flex-start;
	}
	.beside > .call-slot {
		flex: none;
		inline-size: calc(18 * var(--u));
	}
	.beside > .board-slot {
		flex: 1;
	}
</style>
