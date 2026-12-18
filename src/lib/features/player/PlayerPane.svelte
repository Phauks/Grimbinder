<script lang="ts" module>
	/**
	 * The player's pane: Game holds the Script and the Night, Players the player's own Notes
	 * (the one game screen's plan, Dec 17 2026: "Script, Night ... Notes, Guesses") and, in
	 * online play, the game's Chat after them, so Players still opens on the notes.
	 */
	export const PLAYER_PANE = { game: ['script', 'night'], players: ['notes', 'chat'] } as const;
	type Subject = keyof typeof PLAYER_PANE;
	type View = (typeof PLAYER_PANE)[Subject][number];
</script>

<script lang="ts">
	import { untrack, type Snippet } from 'svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import type { LoadedScript } from '#lib/core/data/index.ts';
	import type { PublicRule } from '#lib/core/sync/public-projection.ts';
	import ErrorBoundary from '#lib/features/errors/ErrorBoundary.svelte';
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
	import { besidePlacement, rootRem } from '#lib/ui/layout/beside.ts';
	import { PaneChoice } from '#lib/ui/layout/pane-choice.svelte.ts';
	import PaneScreen from '#lib/ui/layout/PaneScreen.svelte';
	import SubjectPane from '#lib/ui/layout/SubjectPane.svelte';
	import { fillToBottom } from '#lib/ui/primitives/tabs-fill.ts';
	import PlayerSheet from './PlayerSheet.svelte';
	import type { TravellerInPlay } from './travellers-in-play.ts';

	/**
	 * A player's game screen: their grim, and the pane the Storyteller's board has beside it
	 * (Trevor, 2026-12-17: "storyteller view seems much better, so we should look into
	 * consolidation"), from the same frame (PaneScreen, SubjectPane). Beside the grim where the
	 * screen is wide, always shown; on a phone the bar along the bottom picks the grim or a
	 * subject over it (Trevor, 2026-12-17, "B Bottom tabs"). A script read with no game keeps
	 * its own page of tabs (PlayerScriptTabs; Trevor, 2026-12-17: "Players should still be able
	 * to just have a script page").
	 */
	interface Props {
		script: LoadedScript;
		players?: number;
		inPlay?: readonly string[];
		travellers?: readonly TravellerInPlay[];
		rules?: readonly PublicRule[];
		ruleCharacters?: readonly string[];
		/** The player's grim, the board. */
		grim: Snippet;
		/** The player's own notes. */
		notes: Snippet;
		/** The game's chat, in a room with one; `chatUnread` lines not yet read. */
		chat?: Snippet;
		chatUnread?: number;
		/**
		 * The screen's tab as the script page names them (`script`, `night`, `grim`, `notes`):
		 * set from outside, it turns the pane to that view or back to the grim.
		 */
		tab?: string;
	}

	let {
		script,
		players,
		inPlay,
		travellers,
		rules,
		ruleCharacters,
		grim,
		notes,
		chat,
		chatUnread = 0,
		tab = $bindable('script')
	}: Props = $props();

	// Its own choice each time it opens: the grim cover's Player view starts afresh.
	const choice = new PaneChoice<Subject, View>(PLAYER_PANE);

	let screen = $state<HTMLElement>();
	let width = $state(0);
	let height = $state(0);
	/** Inside a dialog (the Storyteller's player view), which keeps clear of the safe area. */
	const inDialog = $derived(!!screen?.closest('[role="dialog"]'));
	// A dialog's room under its header is too short to share between the grim and a pane under
	// it, so there the grim keeps the whole room, with the bar along the bottom.
	const placement = $derived.by(() => {
		const at = besidePlacement(width, height, rootRem());
		return inDialog && at === 'under' ? undefined : at;
	});
	$effect(() => {
		choice.beside = !!placement;
	});
	$effect(() => {
		if (screen) return fillToBottom(screen);
	});

	/** The tab as the script page names it: the grim while it shows, else the pane's view. */
	function current(): string {
		return choice.open && !choice.beside ? choice.view : 'grim';
	}
	// A tab set from outside (joining lands on the script, a seat to pick turns to the grim).
	$effect.pre(() => {
		const wanted = tab;
		untrack(() => {
			if (wanted === current()) return;
			if (wanted === 'script' || wanted === 'night' || wanted === 'notes' || wanted === 'chat')
				choice.show(wanted);
			else choice.hide();
		});
	});
	function choose(chosen: Subject | 'board') {
		choice.choose(chosen);
		tab = current();
	}

	const subjects = $derived<{ value: Subject; label: string; icon: IconSlot; count?: number }[]>([
		{ value: 'game', label: t('room.pane.game'), icon: 'script' },
		{ value: 'players', label: t('room.players.title'), icon: 'players', count: chatUnread }
	]);
	const bar = $derived<
		{ value: Subject | 'board'; label: string; icon: IconSlot; count?: number }[]
	>([{ value: 'board', label: t('player.tab.grim'), icon: 'grimoire' }, ...subjects]);
	const labels: Record<View, string> = {
		script: t('player.tab.script'),
		night: t('player.tab.night'),
		chat: t('voice.chat.title'),
		notes: t('player.tab.notes')
	};
	// Chat only in a room with one.
	const views = (subject: Subject) =>
		PLAYER_PANE[subject]
			.filter((view) => view !== 'chat' || chat)
			.map((view) => ({ value: view, label: labels[view] }));
</script>

<svelte:window bind:innerHeight={height} />

<div
	class="player-pane"
	bind:this={screen}
	bind:clientWidth={width}
	data-beside={placement || undefined}
>
	<PaneScreen
		{placement}
		label={t('room.players.pane')}
		room={inDialog
			? 'var(--fill-room, 100dvh)'
			: 'calc(var(--fill-room, 100dvh) - env(safe-area-inset-bottom))'}
		edge={!inDialog}
		tabs={bar}
		value={choice.tab}
		onChoose={choose}
		scroll
		testid="player-screen"
		{pane}
	>
		<ErrorBoundary area="play">{@render grim()}</ErrorBoundary>
	</PaneScreen>
</div>

{#snippet pane()}
	<div class="side-pane" data-at={placement ?? 'over'}>
		<SubjectPane
			{choice}
			label={t('room.players.pane')}
			{subjects}
			{views}
			viewsLabel={(subject) => t('room.pane.views', { subject })}
			testid="player-pane"
		>
			{#snippet panel(view)}
				<!-- A crash in one view replaces only that view. -->
				<div class="view" class:fills={view === 'chat'} data-testid="player-pane-{view}">
					<ErrorBoundary area="play">
						{#if view === 'notes'}
							{@render notes()}
						{:else if view === 'chat'}
							{@render chat?.()}
						{:else}
							<PlayerSheet
								{view}
								{script}
								{players}
								{inPlay}
								{travellers}
								{rules}
								{ruleCharacters}
							/>
						{/if}
					</ErrorBoundary>
				</div>
			{/snippet}
		</SubjectPane>
	</div>
{/snippet}

<style>
	/* Beside the pane the grim keeps to the room it is given, as the Storyteller's board does
	   (PlayerGrim); on a phone it keeps its size, and scrolls in its room (PaneScreen). */
	.player-pane[data-beside] {
		--board-floor: 0rem;
	}
	/* The pane's own inset from the screen's edge, as the Storyteller's (BoardPane), inside each
	   view's scroll box, so its scroll bar sits on the edge. */
	.side-pane {
		box-sizing: border-box;
		height: 100%;
		padding: var(--menu-inset) 0 0;
		--pane-gutter: calc(var(--menu-inset) + var(--space-2));
	}
	/* Beside the grim its inset is the gutter's, the same on both sides. */
	.side-pane[data-at='side'] {
		margin-inline-start: calc(-1 * var(--space-3));
	}
	/* Each view scrolls on its own; the sheets reach out into its gutter (PlayerSheet). */
	.view {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		padding-inline: var(--pane-gutter, 0rem);
		padding-bottom: var(--space-3);
		/* Room kept for the scrollbar, so nothing moves as it comes and goes (Trevor, 2026-11-17). */
		scrollbar-gutter: stable;
		overscroll-behavior: contain;
		--sheet-bleed: var(--space-3);
	}
	/* The chat scrolls its own lines, with its box below them, as the Storyteller's does. */
	.view.fills {
		display: flex;
		flex-direction: column;
		overflow: hidden;
		padding-bottom: 0;
	}
</style>
