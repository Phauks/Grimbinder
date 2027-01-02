<script lang="ts" module>
	import { moreGlow } from '#lib/ui/more-glow.ts';
	/**
	 * The player's pane: Game holds the Script, the Night, History, the game as the town saw
	 * it (in a room; Trevor, 2026-12-23, picked "One History tab"), a slow game's Votes and a
	 * spectator's Guesses,
	 * Players the player's own Notes
	 * and, in online play, the game's Places, Chat, Transcript and Call after them, so Players still opens on the notes;
	 * More the board's looks and the session (the one game screen's plan, Dec 17 2026: "Script,
	 * Night ... Notes, Guesses ... Theme, Session"), as the Storyteller's More has them.
	 */
	export const PLAYER_PANE = {
		game: ['script', 'night', 'votes', 'history', 'guess'],
		players: ['notes', 'places', 'chat', 'transcript', 'call'],
		more: ['theme', 'session']
	} as const;
	type Subject = keyof typeof PLAYER_PANE;
	type View = (typeof PLAYER_PANE)[Subject][number];
</script>

<script lang="ts">
	import { untrack, type Snippet } from 'svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import type { LoadedScript } from '#lib/core/data/index.ts';
	import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
	import { guessQuestion } from '#lib/core/rules/spectator-guesses.ts';
	import { guessSeats } from '#lib/core/sync/room-guesses.ts';
	import type { PublicRule } from '#lib/core/sync/public-projection.ts';
	import SlowVotes from '#lib/features/nomination-vote/SlowVotes.svelte';
	import ErrorBoundary from '#lib/features/errors/ErrorBoundary.svelte';
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
	import { besidePlacement, rootRem } from '#lib/ui/layout/beside.ts';
	import { playersDialog } from '#lib/features/room/players-dialog.svelte.ts';
	import { PaneChoice } from '#lib/ui/layout/pane-choice.svelte.ts';
	import PanelMoveButton from '#lib/ui/layout/PanelMoveButton.svelte';
	import PaneShutButton from '#lib/ui/layout/PaneShutButton.svelte';
	import PaneWindowButton from '#lib/ui/layout/PaneWindowButton.svelte';
	import PaneScreen from '#lib/ui/layout/PaneScreen.svelte';
	import SubjectPane from '#lib/ui/layout/SubjectPane.svelte';
	import ThemePanel from '#lib/features/settings/ThemePanel.svelte';
	import CallControls from '#lib/features/voice/CallControls.svelte';
	import { callTrouble } from '#lib/features/voice/call-state.ts';
	import { nightTalkSeen } from '#lib/features/voice/night-talk.ts';
	import { gameCallOf } from '#lib/features/voice/game-call.svelte.ts';
	import GameLead from '#lib/features/shell/GameLead.svelte';
	import GameLogo from '#lib/features/shell/GameLogo.svelte';
	import GameToolbar from '#lib/features/shell/GameToolbar.svelte';
	import { fillToBottom } from '#lib/ui/primitives/tabs-fill.ts';
	import PlayerSheet from './PlayerSheet.svelte';
	import SheetBackgroundSelect from './SheetBackgroundSelect.svelte';
	import { settingsDialog } from '#lib/features/settings/settings-dialog.svelte.ts';
	import { joinedRoom } from '#lib/features/room/joined-room.svelte.ts';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import CaptionsStrip from '#lib/features/voice/CaptionsStrip.svelte';
	import type { RoomPlayer } from '#lib/features/room/player.svelte.ts';
	import type { TravellerInPlay } from './travellers-in-play.ts';
	import { gameHasNights, phaseTab } from '#lib/features/reference/game-words.svelte.ts';
	import HideGuessesButton from './HideGuessesButton.svelte';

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
		/** The game as the town saw it (PlayerHistory), in a room or the Storyteller's player view. */
		history?: Snippet;
		/** The game's chat, in a room with one; `chatUnread` lines not yet read. */
		chat?: Snippet;
		chatUnread?: number;
		/**
		 * Where the game is up to, in the toolbar between ☰ and its buttons, as the day and
		 * timer sit in the Storyteller's (PlayerStatusRow).
		 */
		status?: Snippet;
		/** It is night in the game, for the logo's moons. */
		night?: boolean;
		/** The toolbar's buttons, at its right (Print, Share). */
		actions?: Snippet;
		/** More's Session: leaving the game, a Local game's New game. None, no Session. */
		session?: Snippet;
		/** A card floating over the screen (PaneScreen): rating the game that ended. */
		notice?: Snippet;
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
		history,
		chat,
		chatUnread = 0,
		status,
		night,
		actions,
		session,
		notice,
		tab = $bindable('script')
	}: Props = $props();

	/** The name this phone shows in its room, which the Settings cog says (YouButton). */
	const room = $derived(joinedRoom.player);
	const me = $derived(room?.view?.me.name);
	/** The player this device follows (plan M235), on their own screen. */
	const following = $derived(!!room?.view?.following);
	/** Someone watching has guesses to make, or the game is over and there are some to see. */
	const guessing = $derived(
		!!(room?.view?.guesses ?? room?.view?.guessed) &&
			!!guessQuestion(rulesetOf(script), guessSeats(room?.view?.public?.seats ?? []).length)
	);

	// Its own choice each time it opens: the grim cover's Player view starts afresh.
	const choice = new PaneChoice<Subject, View>(PLAYER_PANE, {
		key: 'player',
		stay: ['theme', 'session']
	});

	let screen = $state<HTMLElement>();
	let width = $state(0);
	let height = $state(0);
	/** Inside a dialog (the Storyteller's player view), which keeps clear of the safe area. */
	const gameCall = gameCallOf();
	/**
	 * Your microphone and camera: not while you follow someone, on their screen, unless you may
	 * speak yourself, as you must be able to mute.
	 */
	const controls = $derived(
		gameCall?.call?.reachable && (!following || gameCall.call.maySend) ? gameCall.call : undefined
	);
	const inDialog = $derived(!!screen?.closest('[role="dialog"]'));
	// A dialog's room under its header is too short to share between the grim and a pane under
	// it, so there the grim keeps the whole room, with the bar along the bottom.
	const placement = $derived.by(() => {
		const at = choice.placed(besidePlacement(width, height, rootRem()));
		return inDialog && at === 'under' ? undefined : at;
	});
	$effect(() => {
		choice.beside = placement;
	});
	/**
	 * A laptop's pane over the whole screen, under the toolbar, for the script at full width
	 * (Trevor, 2026-12-18: "yes" to a full-width Script in a game). None on a phone, whose pane
	 * already fills the screen.
	 */
	let wide = $state(false);
	const widened = $derived(wide && !!placement && !choice.own.out);
	$effect(() => {
		if (screen) return fillToBottom(screen);
	});

	/** The tab as the script page names it: the grim while it shows, else the pane's view. */
	function current(): string {
		return (choice.open && !choice.beside) || widened ? choice.view : 'grim';
	}
	// A tab set from outside (joining lands on the script, a seat to pick turns to the grim).
	$effect.pre(() => {
		const wanted = tab;
		untrack(() => {
			if (wanted === current()) return;
			if (wanted === 'script' || wanted === 'night' || wanted === 'notes' || wanted === 'chat')
				choice.show(wanted);
			else {
				choice.hide();
				wide = false;
			}
		});
	});
	// A chat to open from elsewhere on the screen (the Storyteller's face on the board): the pane
	// turns to Chat first, which then opens it.
	$effect.pre(() => {
		if (playersDialog.chatWith === undefined || !chat || inDialog) return;
		untrack(() => {
			choice.show('chat');
			tab = current();
		});
	});
	function choose(chosen: Subject | 'board') {
		choice.choose(chosen);
		if (chosen === 'board') wide = false;
		tab = current();
	}
	function widen() {
		wide = !widened;
		choice.layout.shut = false;
		tab = current();
	}

	/** One mark on Call while something stops this device from being heard or seen. */
	const trouble = $derived(callTrouble(gameCall?.call) ? 1 : 0);
	type Mark = { label: string; icon: IconSlot; count?: number; warn?: boolean };
	const subjects = $derived<({ value: Subject } & Mark)[]>([
		{ value: 'game', label: t('room.pane.game'), icon: 'script' },
		{
			value: 'players',
			label: t('room.players.title'),
			icon: 'players',
			count: chatUnread + trouble,
			warn: trouble > 0
		},
		{ value: 'more', label: t('room.pane.more'), icon: 'more' }
	]);
	const bar = $derived<({ value: Subject | 'board' } & Mark)[]>([
		{ value: 'board', label: t('player.tab.grim'), icon: 'grimoire' },
		...subjects
	]);
	const faces = $derived<Record<View, { label: string; icon: IconSlot }>>({
		script: { label: t('player.tab.script'), icon: 'script' },
		night: { label: phaseTab('night'), icon: 'night' },
		votes: { label: t('nomination-vote.slow.title'), icon: 'vote' },
		history: { label: t('room.pane.history'), icon: 'history' },
		guess: { label: t('guesses.tab'), icon: 'watchers' },
		places: { label: t('voice.place.title'), icon: 'places' },
		chat: { label: t('voice.chat.title'), icon: 'messages' },
		transcript: { label: t('voice.transcript.title'), icon: 'transcript' },
		call: { label: t('voice.call.title'), icon: 'callOpen' },
		notes: { label: t('player.tab.notes'), icon: 'notes' },
		theme: { label: t('settings.theme.title'), icon: 'appearance' },
		session: { label: t('room.pane.session'), icon: 'settings' }
	});
	// Guesses only for someone watching, then for everyone once the game is over (plan M174).
	// Places, Chat, Transcript and Call only in a room with one (the Storyteller's look at a player's screen
	// has no Transcript: a player's own lines are only on their device), History only where the room
	// tells it, Session only where
	// there is a way out of the game, Night only in a game that has nights.
	const views = (subject: Subject) =>
		PLAYER_PANE[subject]
			.filter(
				(view) =>
					(view !== 'guess' || guessing) &&
					(view !== 'places' || (gameCall?.call?.on && !gameCall.call.noStoryteller)) &&
					(view !== 'chat' || chat) &&
					(view !== 'transcript' || (gameCall?.call && !inDialog)) &&
					(view !== 'call' || gameCall?.call) &&
					(view !== 'session' || session) &&
					(view !== 'history' || history) &&
					(view !== 'votes' || room?.view?.slowVotes) &&
					(view !== 'night' || gameHasNights())
			)
			.map((view) => ({
				value: view,
				...faces[view],
				count: view === 'chat' ? chatUnread : view === 'call' ? trouble : undefined,
				warn: view === 'call'
			}));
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
		own={choice.own}
		layout={inDialog ? undefined : choice.layout}
		label={t('room.players.pane')}
		room={inDialog
			? 'var(--fill-room, var(--screen-height))'
			: 'calc(var(--fill-room, var(--screen-height)) - env(safe-area-inset-bottom))'}
		edge={!inDialog}
		tabs={bar}
		value={choice.tab}
		onChoose={choose}
		scroll
		overTop={status || actions ? 'var(--board-toolbar-height)' : undefined}
		wide={widened}
		foot={gameCall?.captioned && !inDialog ? captions : undefined}
		barMiddle={!inDialog && (controls || following) ? callButtons : undefined}
		testid="player-screen"
		{notice}
		{pane}
	>
		<div class="board">
			{#if status || actions}
				<GameToolbar label={t('player.toolbar')} held>
					<!-- ☰ as on the Storyteller's board; the Storyteller's player view is a dialog, whose
					     own X is its way back. -->
					{#if !inDialog}<GameLead /><GameLogo fixed {night} />{/if}
					<span class="status" data-frame="key">{@render status?.()}</span>
					{#if room && following && placement && !inDialog}{@render followPill(room, false)}{/if}
					<!-- Your microphone and camera, where no bottom bar has them (Trevor, 2026-12-22); the
					     Storyteller's look at a player's screen has its own on the board. -->
					{#if placement && !inDialog && controls}<CallControls call={controls} />{/if}
					<!-- The eye first among the buttons (Trevor, 2026-12-18: option A). -->
					<HideGuessesButton />
					{@render actions?.()}
					{#if placement}<IconButton
							icon={widened ? 'paneBeside' : 'paneFullWidth'}
							label={t('player.pane.fullWidth')}
							aria-pressed={widened}
							data-testid="pane-full-width"
							disabled={choice.own.out}
							onclick={widen}
						/>{#if !inDialog}<PanelMoveButton {choice} /><PaneWindowButton
								own={choice.own}
							/><PaneShutButton {choice} />{/if}{/if}
				</GameToolbar>
			{/if}
			<!-- Out of reach while a phone's pane is over it; the toolbar stays in use (overTop). -->
			<div class="grim" inert={(choice.open && !choice.beside) || widened}>
				<ErrorBoundary area="play">{@render grim()}</ErrorBoundary>
			</div>
		</div>
	</PaneScreen>
</div>

{#snippet captions()}{#if gameCall?.call}<CaptionsStrip call={gameCall.call} />{/if}{/snippet}
{#snippet callButtons()}{#if controls}<CallControls
			call={controls}
			bar
		/>{:else if room && following}{@render followPill(room, true)}{/if}{/snippet}

<!-- Downloaded by the spectators who follow someone, not by every game. -->
{#snippet followPill(
	player: RoomPlayer,
	bar: boolean
)}{#await import('./FollowPill.svelte') then { default: FollowPill }}<FollowPill
			{player}
			{bar}
		/>{/await}{/snippet}

{#snippet pane(only?: View)}
	<div
		class="side-pane"
		data-at={only ? 'panel' : choice.own.out ? 'window' : widened ? 'over' : (placement ?? 'over')}
	>
		<SubjectPane
			{choice}
			{only}
			label={t('room.players.pane')}
			{subjects}
			{views}
			viewsLabel={(subject) => t('room.pane.views', { subject })}
			testid="player-pane"
		>
			{#snippet panel(view)}
				<!-- A crash in one view replaces only that view. -->
				<div
					class="view"
					{@attach moreGlow}
					class:fills={view === 'chat' || view === 'transcript'}
					data-testid="player-pane-{view}"
				>
					<ErrorBoundary area="play">
						{#if view === 'notes'}
							{@render notes()}
						{:else if view === 'theme'}
							<!-- The board's looks beside the board, their preview, as the Storyteller's. -->
							<!-- The script's light or dark sheet first, which the page's header had. -->
							<div class="sheet-switch">
								<SheetBackgroundSelect />
								<!-- The one Settings, as the Theme sheet's cog opened it; a phone's pane closes
								     first, so the grim is under it. -->
								<IconButton
									icon="settings"
									label={me ? t('room.settingsNamed', { name: me }) : t('settings.title')}
									data-testid="pane-settings"
									onclick={() => {
										choice.hide();
										settingsDialog.show();
									}}
								/>
							</div>
							<ThemePanel />
						{:else if view === 'session'}
							{@render session?.()}
						{:else if view === 'history'}
							{@render history?.()}
						{:else if view === 'votes'}
							{#if room?.view?.slowVotes}
								<SlowVotes player={room} view={room.view.slowVotes} nights={gameHasNights()} />
							{/if}
						{:else if view === 'guess'}
							{#if room}
								{#await import('./SpectatorGuess.svelte') then { default: SpectatorGuess }}
									<SpectatorGuess player={room} {script} />
								{/await}
							{/if}
						{:else if view === 'places'}
							{#await import('#lib/features/voice/places/PlacesPanel.svelte') then { default: PlacesPanel }}
								{#if gameCall?.call}<PlacesPanel call={gameCall.call} />{/if}
							{/await}
						{:else if view === 'chat'}
							{@render chat?.()}
						{:else if view === 'transcript'}
							{#await import('#lib/features/voice/TranscriptView.svelte') then { default: TranscriptView }}
								<TranscriptView />
							{/await}
						{:else if view === 'call'}
							{#await import('#lib/features/voice/CallView.svelte') then { default: CallView }}
								<CallView nominations night={nightTalkSeen(gameCall?.call?.view?.communication)} />
							{/await}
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
	/* The toolbar over the grim, then the grim in the room left under it. */
	.board {
		--board-room: var(--panel-room);
	}
	/* What lies over the board, such as a quick emoji in its middle (voice/LooseReactions). */
	.grim {
		position: relative;
	}
	.board:has(> :global(.game-toolbar)) > .grim {
		--panel-room: calc(var(--board-room) - var(--board-toolbar-height));
	}
	/* Where the game is up to, between ☰ and the buttons (PlayerStatusRow). */
	.status {
		display: flex;
		flex: 1;
		min-width: 0;
		align-items: center;
		height: var(--tap-target);
		--player-status-gap: 0rem;
		/* The day's sky keeps to the row's height (PlayersDayStatus). */
		--sky-max: calc(var(--tap-target) - var(--space-2));
	}
	/* The player's room row arrives in a box of no size of its own (PlayerView's room-row). */
	.status > :global(*),
	.status :global(.room-row > *) {
		flex: 1;
		min-width: 0;
	}
	.sheet-switch {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
		padding-block: var(--space-2);
	}
	.status :global([data-testid='player-status-row']) {
		height: 100%;
		margin: 0;
	}
	/* What covers it keeps to the row's one line (Game over, Your character). */
	.status :global(.cover) {
		overflow: hidden;
	}
	.status :global(.cover :is(.summary, .action)) {
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}
	.status :global(.cover .summary) {
		font-size: 0.95rem;
		letter-spacing: 0;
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
	/* A page of a panel's own is inset already (PanelBook). */
	.side-pane[data-at='panel'] {
		padding-top: 0;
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
		/* The pane's own top is the sheet's: no space over its first heading, which scrolled off
		   before the heading held still (Trevor, 2026-12-23: "a slight area to scroll above
		   townsfolk"). */
		--sheet-top: 0rem;
	}
	/* The chat and the Transcript scroll their own lines, with their own parts above and below
	   them, from edge to edge, as the Storyteller's do. */
	.view.fills {
		display: flex;
		flex-direction: column;
		overflow: hidden;
		padding: 0;
		scrollbar-gutter: auto;
	}
</style>
