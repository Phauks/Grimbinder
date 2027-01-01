<script module lang="ts">
	import { LazyView, soon } from '#lib/ui/lazy-view.svelte.ts';

	const bluffSets = new LazyView(() => import('#lib/features/bluffs/BluffsSheet.svelte'));
	const script = new LazyView(() => import('./ScriptPane.svelte'));
	const history = new LazyView(() => import('#lib/features/grimoire/HistoryDialog.svelte'));
</script>

<script lang="ts">
	import { onMount, type Snippet } from 'svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import {
		paneSubjects,
		sidePane,
		type PaneTab,
		type PaneView
	} from '#lib/features/room/side-pane.svelte.ts';
	import { roomHost } from '#lib/features/room/host.svelte.ts';
	import PaneScreen from '#lib/ui/layout/PaneScreen.svelte';
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
	import { besidePlacement, rootRem, type BesidePlacement } from '#lib/ui/layout/beside.ts';
	import type { Grimoire } from '#lib/features/grimoire/grimoire.svelte.ts';
	import StorytellerPane from './StorytellerPane.svelte';
	import type { BoardPlayerSource } from '#lib/features/grimoire/board-player-source.ts';
	import CaptionsStrip from '#lib/features/voice/CaptionsStrip.svelte';
	import CallControls from '#lib/features/voice/CallControls.svelte';
	import { playersWaiting } from './players-waiting.ts';
	import { gameCallOf } from '#lib/features/voice/game-call.svelte.ts';
	import SoundboardPanel from '#lib/features/sound/SoundboardPanel.svelte';
	import type { EndedGame } from '#lib/features/board/game-progress.ts';
	import { rulingsWaiting } from '#lib/features/rulings/waiting.svelte.ts';

	/**
	 * The board with the Storyteller's pane: the Day, the Night, Game notes and Players (the grim
	 * as the home screen, Trevor 2026-11-16). Beside it where the screen is wide, under it on an
	 * upright tablet, as player Notes are (plan E3), and always shown there, so the board never
	 * changes size; over the board on a phone, which has room for neither, its subject picked
	 * from the bar along the bottom (PaneScreen). A spectator's board has the same pane, to read
	 * (Trevor, 2026-11-18).
	 */
	interface Props {
		grimoire: Grimoire;
		watching: boolean;
		/** Showing the Grimoire to a player: the pane keeps its place, empty. */
		hidden?: boolean;
		/**
		 * The board's height in a box smaller than the screen (Grim view's dialog), in pixels;
		 * by default the screen's.
		 */
		boxHeight?: number;
		/** Where the pane shows beside the board, if it can (none on a phone). */
		beside?: BesidePlacement;
		/** The Day tab's contents. */
		day: Snippet;
		/** The Night tab's contents; none for a spectator. */
		night?: Snippet;
		/** How many bluffs the game's Demon learns: with any, the pane has a Bluffs view. */
		bluffs?: number;
		/** What the players' screen is drawn from, for the Script view. */
		playerView: BoardPlayerSource;
		/** More's Seats and Session, from the board; a spectator has no Seats. */
		seats?: Snippet;
		session: Snippet;
		/** How the game ended, once it is over, for History. */
		ended?: EndedGame;
		children: Snippet;
	}

	let {
		grimoire,
		watching,
		hidden = false,
		boxHeight,
		beside = $bindable(),
		day,
		night,
		bluffs = 0,
		playerView,
		seats,
		session,
		ended,
		children
	}: Props = $props();

	let width = $state(0);
	let height = $state(0);
	$effect(() => {
		beside = sidePane.placed(besidePlacement(width, height, rootRem()));
	});
	$effect(() => {
		sidePane.beside = beside;
	});

	onMount(() => soon(script, bluffSets, history));

	const host = roomHost();
	const gameCall = gameCallOf();
	const tabs = $derived<{ value: PaneTab; label: string; icon: IconSlot }[]>([
		{ value: 'board', label: t('room.pane.board'), icon: 'grimoire' },
		...paneSubjects(
			watching ? 0 : rulingsWaiting.answers,
			watching,
			playersWaiting(host, gameCall?.call)
		)
	]);
	// A spectator's bar has no Players: the pane shows Game in its place (StorytellerPane).
	const tab = $derived(tabs.some((own) => own.value === sidePane.tab) ? sidePane.tab : 'game');
</script>

<svelte:window bind:innerWidth={width} bind:innerHeight={height} />

<!-- The board's height, the screen's within its safe areas, unless it shares it (--panel-room). -->
<div class="board-pane">
	<PaneScreen
		placement={beside}
		own={sidePane.own}
		layout={sidePane.layout}
		label={t('room.players.pane')}
		room={boxHeight ? `${boxHeight}px` : 'var(--board-room)'}
		edge={!boxHeight}
		{tabs}
		value={tab}
		onChoose={(chosen) => sidePane.choose(chosen)}
		locked={hidden}
		foot={gameCall?.captioned ? captions : undefined}
		notice={ended && !watching ? invite : undefined}
		barMiddle={!watching && gameCall?.call?.reachable ? callButtons : undefined}
		{pane}>{@render children()}</PaneScreen
	>
</div>

{#snippet captions()}{#if gameCall?.call}<CaptionsStrip call={gameCall.call} />{/if}{/snippet}
{#snippet bluffsView()}
	<!-- Shown again, it starts on the sets: leaving the view drops an edit left open (Trevor,
	     2026-11-19). -->
	{#if bluffSets.current}<bluffSets.current
			inline
			open={sidePane.shows('bluffs')}
			readOnly={watching}
			game={grimoire.game}
			characters={grimoire.open.characters}
			max={bluffs}
			dispatch={(command) => grimoire.open.run(command)}
		/>{/if}
{/snippet}
{#snippet soundsView()}<SoundboardPanel />{/snippet}
{#snippet paneBody(only?: PaneView)}
	<StorytellerPane
		{only}
		atTop={!beside && !boxHeight}
		game={grimoire.open}
		run={(command) => grimoire.run(command)}
		{day}
		{night}
		{watching}
		bluffs={bluffs ? bluffsView : undefined}
		script={scriptView}
		{seats}
		sounds={watching ? undefined : soundsView}
		history={historyView}
		{session}
	/>
{/snippet}
{#snippet scriptView()}
	{#if script.current}<script.current source={playerView} />{/if}
{/snippet}
{#snippet historyView()}
	{#if history.current}<history.current inline {grimoire} {ended} />{/if}
{/snippet}

<!-- To take questions about this game from others, asked once it is over (Trevor, 2026-12-31). -->
{#snippet invite()}{#await import('#lib/features/rulings/RulingInvite.svelte') then { default: RulingInvite }}<RulingInvite
			game={grimoire.open}
		/>{/await}{/snippet}

{#snippet callButtons()}{#if gameCall?.call}<CallControls call={gameCall.call} bar />{/if}{/snippet}

{#snippet pane(only?: PaneView)}
	<div
		class="side-pane"
		data-at={only ? 'panel' : sidePane.own.out ? 'window' : (beside ?? 'over')}
		inert={hidden}
	>
		{#if !hidden}{@render paneBody(only)}{/if}
	</div>
{/snippet}

<style>
	.board-pane {
		--board-room: calc(
			var(--screen-height) - env(safe-area-inset-top) - env(safe-area-inset-bottom)
		);
	}
	/* The pane's own inset from the screen's edge, as the toolbar's; Players has no sheet edge
	   to reach out to. The inset is inside each tab's scroll box (--pane-gutter), so its
	   scrollbar sits on the screen's edge and a band reaching into the gutter is not cut off
	   (Trevor, 2026-11-17). */
	.side-pane {
		box-sizing: border-box;
		height: 100%;
		padding: var(--menu-inset) 0 0;
		/* Room for a band to reach out (Collapsible) and still keep the inset. */
		--pane-gutter: calc(var(--menu-inset) + var(--space-2));
		--players-bleed: 0rem;
	}
	/* Beside the board its own inset is the gutter's, the same on both sides, not the beside
	   pane's too; under the board it keeps the screen's width. */
	.side-pane[data-at='side'] {
		margin-inline-start: calc(-1 * var(--space-3));
	}
	/* A page of a panel's own is inset already (PanelBook). */
	.side-pane[data-at='panel'] {
		padding-top: 0;
	}
</style>
