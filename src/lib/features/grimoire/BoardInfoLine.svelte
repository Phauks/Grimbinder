<script lang="ts">
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { shownMeta } from '#lib/features/scripts/shown-script.ts';
	import type { Game } from '#lib/core/model/index.ts';
	import type { PublicCorner } from '#lib/core/sync/public-projection.ts';
	import ModeMenu from '#lib/features/modes/ModeMenu.svelte';
	import { roomHost } from '#lib/features/room/host.svelte.ts';
	import { townPreview } from '#lib/features/room/town-preview.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import BoardWatchers from './BoardWatchers.svelte';
	import { CornerText } from './corner-text.svelte.ts';

	/**
	 * The game's info on one line under the reminder bank (Trevor's pick, 2026-12-23: "A line
	 * under the reminder bank"; it was in the board's lower left corner, cut off beside the
	 * seats). The script's name opens Game info; the join code is never cut off. Where the line
	 * is short, the game's name goes first, then the author, then the Storyteller, and with
	 * large text on a small phone Game time and the night or day, each whole or not at all. A
	 * player's grim keeps the corner (BoardCorner), with the same words (corner-text.svelte.ts).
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

	const text = new CornerText(() => ({
		meta: shownMeta(game.script),
		storytellerName: game.storytellerName,
		corner,
		roomCode: roomHost().code
	}));
	/** See as Town has the town's own info in its corner. */
	const covered = $derived(!watching && townPreview.on);
</script>

{#if text.name}<div
		class="info-line"
		class:covered
		{inert}
		data-tight
		data-on-board
		data-testid="script-title"
		bind:this={element}
	>
		<!-- A mode's name opens its actions (Alternative game modes, Trevor 2026-10-18). -->
		<span class="name"
			><ModeMenu
				{game}
				{startedAt}
				{endedAt}
				phase={gamePhase}
				watcherCount={text.watchers}
				onShare={watching ? undefined : onShare}
				><span class:mode={text.modeInName} data-testid={text.modeInName ? 'game-mode' : undefined}
					>{text.name}</span
				></ModeMenu
			></span
		>
		{#if text.modes.length > 0}<span class="modes"
				>{#each text.modes as mode, i (i)}<span class="mode" data-testid="game-mode">{mode}</span
					>{/each}</span
			>{/if}
		<!-- Laid out from the right, so the last here is the first to go. -->
		<span class="more">
			{#if text.storyteller}<span data-testid="board-storyteller"
					>{t('settings.storytellerLine', { name: text.storyteller })}</span
				>{/if}
			{#if text.author}<span>by {text.author}</span>{/if}
			{#if text.players}<span data-testid="board-players"
					>{t('modes.info.players')}: {text.players}</span
				>{/if}
			{#if text.version}<span data-testid="board-version"
					>{t('modes.info.version')}: {text.version}</span
				>{/if}
			{#if text.game}<span data-testid="board-game">{text.game}</span>{/if}
		</span>
		<span class="now">
			{#if text.watchers > 0}<BoardWatchers count={text.watchers} />{/if}
			<!-- Read only: Share is the toolbar's Share button (Trevor, 2026-10-24). -->
			{#if text.joinCode}<span data-testid="board-room-code"
					><span class="join-label">{t('room.joinCode')}</span>
					{#if text.inRoom}<span class="join code">{text.joinCode}</span>{:else}<NoneState
							inline
						/>{/if}</span
				>{/if}
			{#if text.phase}<span class="phase" data-testid="board-phase">{text.phase}</span>{/if}
			{#if text.gameTime}<span class="clock" data-testid="board-game-clock"
					><span class="label">{t('history.gameLength')}:</span>
					<span class="code" role="timer">{text.gameTime}</span></span
				>{/if}
		</span>
	</div>{/if}

<style>
	.info-line {
		container-type: inline-size;
		flex: none;
		display: flex;
		align-items: center;
		gap: var(--space-3);
		height: 1.4rem;
		margin: 0 var(--space-2) var(--space-1);
		font-size: 0.75rem;
		line-height: 1.4rem;
		white-space: nowrap;
		color: var(--on-surface-muted);
		/* Straight on the board, with no band behind it, so a faint halo keeps it readable on
		   any background or image (Trevor, 2026-10-23). */
		text-shadow: 0 0 0.3em var(--surface);
	}
	.covered {
		visibility: hidden;
	}
	.name {
		min-width: 3rem;
		font-family: var(--font-heading);
		font-size: 0.9rem;
		color: var(--heading);
	}
	.modes {
		display: flex;
		gap: var(--space-2);
		min-width: 0;
	}
	.modes .mode {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	/* The game mode, apart from the script: in the accent colour. */
	.mode {
		color: var(--accent);
		font-family: var(--font-control);
	}
	/* One line of the words that fit whole; the rest wrap under it, out of sight. The empty
	   first box, as tall as the line, lets even the first of them wrap. */
	.more {
		flex: 1 1 0;
		display: flex;
		flex-flow: row-reverse wrap;
		justify-content: flex-end;
		column-gap: var(--space-3);
		min-width: 0;
		height: 100%;
		overflow: hidden;
	}
	.more::before {
		content: '';
		height: 1.4rem;
		margin-inline-start: calc(-1 * var(--space-3));
	}
	.now {
		flex: none;
		display: flex;
		align-items: center;
		gap: var(--space-3);
	}
	.code {
		color: var(--on-surface);
		font-family: var(--font-control);
		font-variant-numeric: tabular-nums;
		letter-spacing: 0.08em;
	}
	.join {
		font-size: 0.95rem;
		font-weight: 700;
	}
	/* A phone: Game time is clear without its label, which stays for screen readers. */
	@container (max-width: 34rem) {
		.name,
		.modes {
			margin-inline-end: calc(-1 * var(--space-1));
		}
		.now {
			gap: var(--space-2);
		}
		.label {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
		}
	}
	/* A small phone, or large text: first the join code goes without its label, then Game time
	   goes, then the night or day, which other parts of the screen have too. Screen readers
	   keep them all. */
	@container (max-width: 22rem) {
		.join-label {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
		}
	}
	@container (max-width: 18.5rem) {
		.name {
			min-width: 2rem;
		}
		.clock {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
		}
	}
	@container (max-width: 13.5rem) {
		.phase {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
		}
	}
</style>
