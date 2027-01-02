<script module lang="ts">
	import { LazyView, soon } from '#lib/ui/lazy-view.svelte.ts';

	// The board opens on the Day or the Night, so the rest arrive just after it.
	const votes = new LazyView(() => import('#lib/features/nomination-vote/VotesView.svelte'));
	const players = new LazyView(() => import('#lib/features/room/PlayersPanel.svelte'));
	const chat = new LazyView(() => import('#lib/features/voice/ChatHere.svelte'));
	const transcript = new LazyView(() => import('#lib/features/voice/TranscriptView.svelte'));
	const call = new LazyView(() => import('#lib/features/voice/CallView.svelte'));
	const towns = new LazyView(() => import('#lib/features/room/game-towns/TownsPanel.svelte'));
	const places = new LazyView(() => import('#lib/features/voice/places/PlacesPanel.svelte'));
	const notes = new LazyView(() => import('#lib/features/room/StorytellerNotes.svelte'));
</script>

<script lang="ts">
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import { playersWaiting } from './players-waiting.ts';
	import { sessionDialogs } from './session-dialogs.svelte.ts';
	import { phoneVotesOn } from '#lib/features/nomination-vote/phone-votes.ts';
	import { gameSettings } from '#lib/features/game-settings/game-settings.svelte.ts';
	import { gameModeOf } from '#lib/features/modes/game-mode.ts';
	import { nightTalkOf, outsideOf } from '#lib/features/voice/night-talk.ts';
	import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
	import { gameCallOf } from '#lib/features/voice/game-call.svelte.ts';
	import { onMount, type Snippet } from 'svelte';
	import type { Command } from '#lib/core/engine/index.ts';
	import { stageStarts } from '#lib/features/board/game-progress.ts';
	import { historyStage } from '../history.ts';
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
	import type { OpenGame } from '#lib/features/game/session.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import SubjectPane from '#lib/ui/layout/SubjectPane.svelte';
	import { inSampleFrame } from '#lib/features/room/host-storage.ts';
	import { gameTownsOf, roomHost } from '#lib/features/room/host.svelte.ts';
	import { playersDialog } from '#lib/features/room/players-dialog.svelte.ts';
	import {
		PANE_VIEWS,
		paneSubjects,
		sidePane,
		type PaneSubject,
		type PaneView
	} from '#lib/features/room/side-pane.svelte.ts';
	import DayCounts from '#lib/features/day/DayCounts.svelte';
	import { featuresHere, phaseTab } from '#lib/features/reference/game-words.svelte.ts';
	import { rulingsWaiting } from '#lib/features/rulings/waiting.svelte.ts';
	import SecretChoiceButton from '#lib/features/secret-choice/SecretChoiceButton.svelte';
	import { LiveDay } from '#lib/features/day/live-day.svelte.ts';

	/**
	 * The Storyteller's pane (plan M86; the grim as the home screen, Trevor 2026-11-16), beside
	 * the board where there is room and over it on a phone, where the bar along the bottom picks
	 * the subject (Trevor, 2026-12-17, "B Bottom tabs"). Beside it every view is one tap in the
	 * rail (Trevor, 2026-12-22). Three subjects (2026-11-18: "only game, players, and more"):
	 * Game, the day and night; Players, them and the
	 * notes; More, what the board's ⋯ menu held. History is Game's last view, so More fits a
	 * phone without its own ⋯ (Trevor, 2026-11-19). Players counts what waits from them.
	 *
	 * A spectator gets the same pane, to read (Trevor, 2026-11-18): Game's Day, Bluffs,
	 * Votes, Script and History, and More's Session, without the night's steps, the players, rulings, the seats or sounds.
	 */
	interface Props {
		game: OpenGame;
		/** How a note is saved: the board's, with its toasts, or the game's own. */
		run?: (command: Command) => boolean;
		/** The Day's contents, from the board. */
		day: Snippet;
		/** The Night's contents, from the board; none for a spectator, or a game with no nights. */
		night?: Snippet;
		/** The Demon's bluffs; none in a mode without them (Sushi Buffet, Whale Buffet). */
		bluffs?: Snippet;
		/** The players' script. */
		script: Snippet;
		/** More's views, from the board; a spectator's pane has no Seats or Sounds. */
		seats?: Snippet;
		sounds?: Snippet;
		history: Snippet;
		session: Snippet;
		/** A spectator's pane: only what they may read. */
		watching?: boolean;
		/** One view alone, in a panel out of the pane (SubjectPane). */
		only?: PaneView;
	}

	let {
		game,
		run = (command) => game.run(command).ok,
		day,
		night,
		bluffs,
		script,
		seats,
		sounds,
		history,
		session,
		watching = false,
		only
	}: Props = $props();
	const live = $derived(new LiveDay(game));
	onMount(() => soon(notes, votes, ...(watching ? [] : [players, places, chat, call, transcript])));

	/** The stage a note was written in, the same one History puts it under. */
	function stageOf(when: { at: number; days: number }) {
		return historyStage(when, stageStarts.read(game.game.gameId));
	}

	const host = roomHost();
	const gameCall = gameCallOf();
	const waiting = $derived(playersWaiting(host, gameCall?.call));

	/** Whom players may message, and what they may do at night, for Room Settings: this game's own choice. */
	const nightTalk = $derived(
		nightTalkOf(
			rulesetOf(game.game.script),
			gameSettings.of(gameSettings.gameId),
			(choices) => gameSettings.set(gameSettings.gameId, choices),
			gameModeOf(game.game)?.setup.privateMessages?.kind
		)
	);

	/** Call's Public listing: a phone's sheet closes first, as for what Session opens. */
	const listing = $derived({
		on: !!host.listing.current,
		open() {
			sidePane.hide();
			sessionDialogs.listing = true;
		}
	});

	/** What people outside a place or a private talk see of it: this game's own choice. */
	const outside = $derived(
		outsideOf(rulesetOf(game.game.script), gameSettings.of(gameSettings.gameId), (choices) =>
			gameSettings.set(gameSettings.gameId, choices)
		)
	);

	const faces = $derived<Record<PaneView, { label: string; icon: IconSlot }>>({
		day: { label: phaseTab('day'), icon: 'day' },
		night: { label: phaseTab('night'), icon: 'night' },
		votes: { label: t('room.pane.votes'), icon: 'vote' },
		bluffs: { label: t('room.pane.bluffs'), icon: 'yourCharacter' },
		script: { label: t('player.tab.script'), icon: 'script' },
		players: { label: t('room.players.title'), icon: 'players' },
		towns: { label: t('modes.towns.all'), icon: 'home' },
		places: { label: t('voice.place.title'), icon: 'places' },
		chat: { label: t('voice.chat.title'), icon: 'messages' },
		transcript: { label: t('voice.transcript.title'), icon: 'transcript' },
		call: { label: t('voice.call.title'), icon: 'callOpen' },
		notes: { label: t('room.pane.notes'), icon: 'notes' },
		rulings: { label: t('rulings.title'), icon: 'faq' },
		seats: { label: t('room.pane.seats'), icon: 'arrange' },
		sounds: { label: t('room.pane.sounds'), icon: 'sound' },
		theme: { label: t('settings.theme.title'), icon: 'appearance' },
		history: { label: t('room.pane.history'), icon: 'history' },
		session: { label: t('room.pane.session'), icon: 'settings' }
	});
	/** Where what waits from the players is seen to: the chat in a call, else the inbox. */
	const waitingView = $derived<PaneView>(gameCall?.call ? 'chat' : 'players');
	const subjects = $derived(paneSubjects(watching ? 0 : rulingsWaiting.answers, watching, waiting));
	/** Each town's game, in a game with several. */
	const townGames = $derived(watching ? [] : gameTownsOf(host, game.game.gameId));
	/**
	 * What a view needs from the board; a spectator's board gives no Night, Seats or Sounds. Votes
	 * needs a game with nominations (Trevor, 2027-01-02). Places needs a call, which the Features page's demo starts as it opens.
	 */
	const given = $derived<Partial<Record<PaneView, unknown>>>({
		bluffs,
		night,
		votes: featuresHere().has('nominations'),
		seats,
		sounds,
		towns: townGames.length > 1,
		places: gameCall?.call?.on || inSampleFrame(),
		rulings: !watching
	});
	function views(subject: PaneSubject) {
		return (PANE_VIEWS[subject] as readonly PaneView[])
			.filter((view) => !(view in given) || given[view])
			.map((view) => ({
				value: view,
				...faces[view],
				...(view === 'rulings' && { count: rulingsWaiting.answers, warn: true }),
				...(view === waitingView && { count: waiting.unread, warn: waiting.urgent }),
				...(view === 'players' &&
					waiting.outside && {
						count: waiting.outside + (waitingView === 'players' ? waiting.unread : 0)
					}),
				...(view === 'call' && { count: waiting.call, warn: true })
			}));
	}
</script>

<!-- The day's counts head the pane on every view (Trevor, 2026-11-20: "they should be on every
     screen on the top"); which day it is, game info already says. On a phone they are small,
     as they were in the sheet's header (2026-11-19, "B Header, compact"). None where nobody dies and there are no sides. -->
{#snippet counts()}
	{#if sidePane.beside}<DayCounts game={live} onBoard />{:else}<DayCounts
			game={live}
			compact
		/>{/if}
{/snippet}

<!-- A spectator's pane shows what it has: Game in place of Players, Day in place of Night (the
     store is the Storyteller's too, and keeps its choice). -->
<SubjectPane
	choice={sidePane}
	{only}
	label={t('room.players.pane')}
	{subjects}
	{views}
	head={featuresHere().has('death') ? counts : undefined}
	viewsLabel={(subject) => t('room.pane.views', { subject })}
	testid="storyteller-pane"
>
	{#snippet panel(view)}
		{#if view === 'day'}
			<div class="phase" data-testid="pane-day">
				<!-- A game with no Votes, where the button is, has it here. -->
				{#if !given.votes && !watching && !game.viewOnly}<SecretChoiceButton
						game={game.game}
					/>{/if}
				{@render day()}
			</div>
		{:else if view === 'night'}
			<div class="phase" data-testid="pane-night">{@render night?.()}</div>
		{:else if view === 'votes'}
			<div class="notes" {@attach moreGlow} data-testid="pane-votes">
				{#if votes.current}<votes.current
						{game}
						run={watching || game.viewOnly ? undefined : run}
					/>{/if}
			</div>
		{:else if view === 'bluffs'}
			<div class="phase">{@render bluffs?.()}</div>
		{:else if view === 'script'}
			<div class="phase">{@render script()}</div>
		{:else if view === 'players'}
			<div class="players">
				{#if players.current}<players.current {game} {run} />{/if}
			</div>
		{:else if view === 'towns'}
			<div class="notes" {@attach moreGlow} data-testid="pane-towns">
				{#if towns.current}<towns.current {game} games={townGames} />{/if}
			</div>
		{:else if view === 'places'}
			<div class="notes" {@attach moreGlow} data-testid="pane-places">
				{#if places.current && gameCall?.call}
					<places.current call={gameCall.call} runs {outside} />
				{/if}
			</div>
		{:else if view === 'chat'}
			<div class="players">
				{#if chat.current}<chat.current bind:open={playersDialog.chatWith} />{/if}
			</div>
		{:else if view === 'transcript'}
			<div class="players">
				{#if transcript.current}<transcript.current />{/if}
			</div>
		{:else if view === 'call'}
			<div class="notes" {@attach moreGlow}>
				{#if call.current}<call.current
						runs
						offline={host.status !== 'open'}
						nominations={phoneVotesOn(gameSettings.gameId, gameCall)}
						night={nightTalk}
						listing={watching ? undefined : listing}
					/>{/if}
			</div>
		{:else if view === 'notes'}
			<!-- Each written where it sits (Trevor, 2026-11-02). -->
			<div class="notes" {@attach moreGlow} data-testid="game-notes">
				{#if notes.current}<notes.current {game} {run} {stageOf} />{/if}
			</div>
		{:else if view === 'rulings'}
			<!-- Its own download: most games never ask. -->
			<div class="notes" {@attach moreGlow} data-testid="pane-rulings">
				{#await import('#lib/features/rulings/RulingsPane.svelte') then { default: RulingsPane }}
					<RulingsPane {game} {run} wide={!!sidePane.beside} />
				{/await}
			</div>
		{:else if view === 'seats'}
			<div class="phase">{@render seats?.()}</div>
		{:else if view === 'sounds'}
			<div class="phase">{@render sounds?.()}</div>
		{:else if view === 'theme'}
			<!-- The board's looks beside the board, their preview (Trevor, 2026-11-18). -->
			<div class="notes" {@attach moreGlow} data-testid="pane-theme">
				{#await import('#lib/features/settings/ThemePanel.svelte') then { default: ThemePanel }}
					<ThemePanel />
				{/await}
			</div>
		{:else if view === 'history'}
			<div class="phase">{@render history()}</div>
		{:else}
			<div class="phase">{@render session()}</div>
		{/if}
	{/snippet}
</SubjectPane>

<style>
	.phase {
		display: flex;
		flex: 1;
		flex-direction: column;
		min-height: 0;
	}
	.notes {
		padding-inline: var(--pane-gutter, 0rem);
		/* The last row ends clear of a phone's bottom bar (Trevor, 2026-12-23), in every view. */
		padding-block-end: var(--space-3);
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		/* Room kept for the scrollbar, so nothing moves as it comes and goes (Trevor, 2026-11-17). */
		scrollbar-gutter: stable;
		overscroll-behavior: contain;
	}
	/* Players scrolls itself, with the gutter inside its own scroll box. */
	.players {
		display: flex;
		flex: 1;
		flex-direction: column;
		gap: var(--space-2);
		min-height: 0;
	}
</style>
