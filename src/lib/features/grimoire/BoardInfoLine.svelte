<script lang="ts">
	import { shownMeta } from '#lib/features/scripts/shown-script.ts';
	import type { Game } from '#lib/core/model/index.ts';
	import type { PublicCorner } from '#lib/core/sync/public-projection.ts';
	import ModeMenu from '#lib/features/modes/ModeMenu.svelte';
	import { gameTownsOf, roomHost } from '#lib/features/room/host.svelte.ts';
	import { townPreview } from '#lib/features/room/town-preview.svelte.ts';
	import { CornerText } from './corner-text.svelte.ts';
	import InfoLine from './InfoLine.svelte';

	/**
	 * The game's info on one line under the reminder bank (Trevor's pick, 2026-12-23: "A line
	 * under the reminder bank"; it was in the board's lower left corner, cut off beside the
	 * seats). The script's name opens Game info. A player's
	 * grim and Public Town have the same line (TownInfoLine).
	 */
	interface Props {
		game: Game;
		/** A spectator's board: nothing to share or edit. */
		watching?: boolean;
		/** The lines to show, as Theme > Board has them (corner-lines.ts). */
		corner: PublicCorner;
		/** When the game started and ended, for the Game info sheet. */
		startedAt?: number;
		endedAt?: number;
		/** The night or day in play, for the Game info sheet. */
		gamePhase?: string;
		/** Read only while the grim is shown to a player. */
		inert?: boolean;
		/** Game info's join code opens Share. */
		onShare: () => void;
		/** The line itself, for Export's picture. */
		element?: HTMLElement;
	}
	let {
		game,
		watching = false,
		corner,
		startedAt,
		endedAt,
		gamePhase,
		inert = false,
		onShare,
		element = $bindable()
	}: Props = $props();

	const town = $derived(gameTownsOf(roomHost(), game.gameId).indexOf(game.gameId));
	const text = new CornerText(() => ({
		meta: shownMeta(game.script),
		storytellerName: game.storytellerName,
		corner,
		roomCode: roomHost().code,
		town: watching || town < 0 ? undefined : town
	}));
	/** See as Town has the town's own line. */
	const covered = $derived(!watching && townPreview.on);
</script>

<InfoLine {text} {inert} {covered} bind:element>
	<!-- A mode's name opens its actions (Alternative game modes, Trevor 2026-10-18). -->
	{#snippet opens(name)}<ModeMenu
			{game}
			{startedAt}
			{endedAt}
			phase={gamePhase}
			watcherCount={text.watchers}
			onShare={watching ? undefined : onShare}>{@render name()}</ModeMenu
		>{/snippet}
</InfoLine>
