<script lang="ts">
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import type { ComponentProps } from 'svelte';
	import {
		cornerHeights,
		fitCornerLines,
		type CornerHeights,
		type OptionalLine
	} from '#lib/features/board/corner-room.ts';
	import type { ScriptMeta } from '#lib/core/data/index.ts';
	import type { PublicCorner } from '#lib/core/sync/public-projection.ts';
	import TownGameInfo from '#lib/features/modes/TownGameInfo.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ScriptLogo from '#lib/features/scripts/ScriptLogo.svelte';
	import AdminWatching from './AdminWatching.svelte';
	import BoardWatchers from './BoardWatchers.svelte';
	import { CornerText } from './corner-text.svelte.ts';

	/**
	 * The lower left corner of a player's grim and the Public Town (Trevor, 2026-10-17): the
	 * script's name, small and clear of the seats, the game being played (Trevor, 2026-12-17),
	 * with the game's mode and rules, the author, the Storyteller, the join code and Game time
	 * under it, and who watches above it. Its lines are the ones the Storyteller's board sends
	 * (plan J13, corner-lines.ts); its name opens a read-only Game info (TownGameInfo). The
	 * Storyteller's own board has the same words on a line under the bank (BoardInfoLine).
	 */
	interface Props {
		meta?: ScriptMeta;
		storytellerName?: string;
		/** The name opens Game info, read only, for this room (TownGameInfo). */
		townInfo?: Pick<ComponentProps<typeof TownGameInfo>, 'roomCode' | 'storyteller' | 'seats'>;
		/** The lines under the name, as the Storyteller's board shows them (corner-lines.ts). */
		corner?: PublicCorner;
		/** The join code to show. */
		roomCode?: string;
		/** The script's logo before its name (Trevor, 2026-10-24). */
		logo?: string;
		/** How wide the corner may be for a given height, in px (corner-room.ts). */
		fitRoom: (height: number) => number;
		/** The board's width and the root font size, in px. */
		width: number;
		rootFont: number;
		/** The corner's size, kept clear of reminders. */
		titleW?: number;
		titleH?: number;
	}

	let {
		meta,
		storytellerName,
		townInfo,
		corner,
		roomCode,
		logo,
		fitRoom,
		width,
		rootFont,
		titleW = $bindable(0),
		titleH = $bindable(0)
	}: Props = $props();

	const text = new CornerText(() => ({ meta, storytellerName, corner, roomCode }));
	/** Where the corner has no room for the game's name, it starts the line under it. */
	const gameCanShare = $derived(text.modes.length > 0 || !!text.author);
	/** The day or night and Game time, kept together where the corner has room for them. */
	const showClockLine = $derived(!!text.phase || !!text.gameTime);
	/** Between lines that share one: Svelte trims plain spaces at a block's edges. */
	const SEPARATOR = ' · ';

	/**
	 * The script's name in the corner keeps clear of every seat and name (Trevor, 2026-10-18),
	 * cut short with an ellipsis where it would reach one (always the lower left). The lines it
	 * has room for are chosen from heights that don't change with the choice (corner-room.ts).
	 */
	let titleEl = $state<HTMLElement>();
	let heights = $state.raw<CornerHeights>({ base: 0, game: 0, clock: 0, rule: 0 });
	const cornerFit = $derived(
		fitCornerLines(
			heights,
			{
				rules: text.modes.length,
				game: !!text.game,
				gameCanShare,
				clock: showClockLine,
				clockCanShare: !!text.joinCode
			},
			fitRoom,
			2 * rootFont
		)
	);
	/** Whether the game's name and Game time have lines of their own, and the rules one each. */
	const gameFits = $derived(cornerFit.game);
	const clockFits = $derived(cornerFit.clock);
	const modeLines = $derived(
		cornerFit.stack ? text.modes : text.modes.length ? [text.modes.join(' + ')] : []
	);
	/** The corner's lines as drawn now: the optional ones carry `data-line`. */
	function measureLines() {
		if (!titleEl) return;
		const height = (el: Element) => parseFloat(getComputedStyle(el).height) || 0;
		heights = cornerHeights(
			height(titleEl),
			[...titleEl.querySelectorAll<HTMLElement>(':scope > [data-line]')].map((el) => ({
				line: el.dataset.line as OptionalLine,
				height: height(el)
			})),
			heights
		);
	}
</script>

<!-- The day or night, then Game time: a line each, or after the join code where the corner has
     no lines to spare (shared), where Game time's label is for screen readers only. -->
{#snippet clockLine(shared: boolean)}
	{#if text.phase}<span data-testid="board-phase" class:line={!shared}>{text.phase}</span
		>{/if}{#if shared && text.phase && text.gameTime}{SEPARATOR}{/if}{#if text.gameTime}<span
			data-testid="board-game-clock"
			class:line={!shared}
			>{#if shared}<span class="visually-hidden">{t('history.gameLength')}</span>{:else}{t(
					'history.gameLength'
				)}:{/if}
			<span class="code" role="timer">{text.gameTime}</span></span
		>{/if}
{/snippet}

{#snippet nameLine()}<span class="name-line"
		>{#if logo}<ScriptLogo src={logo} class="corner-logo" />{/if}<span
			class="script-name"
			class:mode={text.modeInName}
			data-testid={text.modeInName ? 'game-mode' : undefined}>{text.name}</span
		></span
	>{/snippet}

<!-- The game's name at the start of the line under the script's name, where it has no line of
     its own. -->
{#snippet sharedGame()}
	{#if text.game && !gameFits}<span class="shared-game"
			><span data-testid="board-game">{text.game}</span>{SEPARATOR}</span
		>{/if}
{/snippet}

{#snippet codeLine()}
	<span class="room-code-line"
		>{t('room.joinCode')}
		{#if text.inRoom}<span class="code">{text.joinCode}</span>{:else}<NoneState
				inline
			/>{/if}{#if showClockLine && !clockFits}{SEPARATOR}{@render clockLine(true)}{/if}</span
	>
{/snippet}

<AdminWatching {roomCode} />

{#if text.name}
	<!-- Small in the lower left corner, clear of the seats (Trevor, 2026-10-17). -->
	<p
		class="corner-title"
		data-tight
		data-on-board
		style:max-width={width > 0 ? `${(cornerFit.room / width) * 100}%` : undefined}
		class:no-room={width > 0 && cornerFit.room < 2 * rootFont}
		data-testid="script-title"
		bind:clientWidth={titleW}
		bind:clientHeight={() => titleH, (h) => ((titleH = h), measureLines())}
		bind:this={titleEl}
	>
		<!-- Who watches the view-only grimoire, above the name (Trevor,
		     2026-10-22); held off the title's own height so the corner's measurements stay as
		     they are. -->
		{#if text.watchers > 0}<span class="above"><BoardWatchers count={text.watchers} /></span>{/if}
		<!-- Game info from the name, with the Storyteller's profile in it (Trevor, 2026-10-30). -->
		{#if townInfo && meta}<TownGameInfo
				{meta}
				storytellerName={storytellerName?.trim()}
				{corner}
				{...townInfo}>{@render nameLine()}</TownGameInfo
			>{:else}{@render nameLine()}{/if}
		<!-- The game being played, a line of its own where the corner has room for it. -->
		{#if text.game && gameFits}<span class="author" data-line="game" data-testid="board-game"
				>{text.game}</span
			>{/if}
		<!-- The mode and rules take the author's line: a line each where the corner has room
		     for them all (corner-room.ts), else one line joined with " + ". -->
		{#each modeLines as line, i (i)}{#if i === 0 && text.game && !gameFits}<span class="mode"
					>{@render sharedGame()}<span data-testid="game-mode">{line}</span></span
				>{:else}<span class="mode" data-testid="game-mode" data-line={i > 0 ? 'rule' : undefined}
					>{line}</span
				>{/if}{:else}{#if text.author}<span class="author"
					>{@render sharedGame()}by {text.author}</span
				>{/if}{/each}
		{#if text.version}<span class="author" data-testid="board-version"
				>{t('modes.info.version')}: {text.version}</span
			>{/if}
		{#if text.players}<span class="author" data-testid="board-players"
				>{t('modes.info.players')}: {text.players}</span
			>{/if}
		<!-- Who runs the game, under the author (Trevor, 2026-10-23); no line when unnamed. -->
		{#if text.storyteller}<span class="author" data-testid="board-storyteller"
				>{t('settings.storytellerLine', { name: text.storyteller })}</span
			>{/if}
		<!-- The room's join code, to read without opening Share (Trevor, 2026-10-22). Kept in
		     place before a room opens, so nothing moves when its code arrives. Read only: Share
		     is the toolbar's Share button (Trevor, 2026-10-24). -->
		{#if text.joinCode}<span class="room-code" data-testid="board-room-code"
				>{@render codeLine()}</span
			>{/if}
		<!-- The game's length (Trevor, 2026-10-23), kept in place before the first night so
		     nothing moves when it starts. -->
		{#if showClockLine && clockFits}<span class="game-clock" data-line="clock"
				>{@render clockLine(false)}</span
			>{/if}
	</p>
{/if}

<style>
	/* The game mode, apart from the script: in the accent colour. */
	.mode {
		color: var(--accent);
		font-family: var(--font-control);
	}
	.corner-title .mode {
		font-size: 0.8em;
	}
	.corner-title {
		position: absolute;
		/* Clear of the camera and corners when its part fills the screen (FullScreenStage). */
		left: var(--edge-left, var(--space-1));
		/* Above a player's reminder tray, docked in the town (PlayerGrim `--foot-room`). */
		bottom: calc(var(--edge-bottom, var(--space-1)) + var(--foot-room, 0rem));
		z-index: var(--z-above);
		display: grid;
		/* Until the board is measured; then as wide as the corner's room (corner-room.ts). */
		max-width: 32%;
		margin: 0;
		font-family: var(--font-heading);
		line-height: 1.15;
		color: var(--heading);
		/* Straight on the board, with no band behind it, so a faint halo keeps it readable on
		   any background or image (Trevor, 2026-10-23). */
		text-shadow: 0 0 0.3em var(--surface);
		pointer-events: none;
	}
	/* Above the corner, as wide as it needs: the corner's room is for the name. Shown even
	   where the name has no room, and tappable though the corner is not. */
	.corner-title > .above {
		position: absolute;
		left: 0;
		bottom: 100%;
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--space-1);
		width: max-content;
		max-width: 70vw;
		padding-bottom: var(--space-1);
		overflow: visible;
		visibility: visible;
		pointer-events: auto;
	}
	.corner-title.no-room {
		visibility: hidden;
	}
	/* One line each, cut short rather than wrapping up into the seats (Trevor, 2026-10-18). */
	.corner-title > span {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.corner-title .script-name {
		font-size: 0.9rem;
	}
	/* The logo, then the name cut short beside it. */
	.name-line {
		display: flex;
		align-items: center;
		gap: var(--space-1);
		min-width: 0;
	}
	.name-line .script-name {
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.name-line :global(.corner-logo) {
		width: 1.6rem;
		height: 1.6rem;
	}
	/* The small lines under the name: 0.75rem, 12px at the default text size, the least that
	   stays readable on a phone (Impeccable scan of beta, 2026-11-05: 11.2px flagged). */
	.corner-title .shared-game {
		font-family: var(--font-heading);
		font-size: 0.75rem;
		/* The line is as tall as without it, whatever its font (corner-room.ts counts on it). */
		line-height: 0;
		color: var(--on-surface-muted);
	}
	.corner-title .author {
		font-size: 0.75rem;
		color: var(--on-surface-muted);
	}
	.room-code {
		display: block;
		min-width: 0;
		color: var(--on-surface-muted);
		font-size: 0.75rem;
	}
	/* Read only, in the join code's look, one line. */
	.game-clock {
		display: block;
		overflow: hidden;
		color: var(--on-surface-muted);
		font-size: 0.75rem;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.game-clock .line {
		display: block;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.room-code .code,
	.game-clock .code {
		color: var(--on-surface);
		font-family: var(--font-control);
		font-variant-numeric: tabular-nums;
		letter-spacing: 0.08em;
	}
	/* One line, cut short like the corner's other lines: wrapping would make the corner taller
	   as its room shrinks, and the room would shrink again (corner-room.ts). */
	.room-code-line {
		display: block;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>
