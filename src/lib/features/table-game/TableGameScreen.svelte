<script lang="ts" module>
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';

	/** A view a game adds to its Game subject, after its turn (points, a list of places). */
	export interface TableView {
		value: string;
		label: string;
		icon: IconSlot;
		content: Snippet;
		/** Only beside a wide table; a phone shows it under the ring instead. */
		wideOnly?: boolean;
	}
</script>

<script lang="ts">
	import { untrack, type Snippet } from 'svelte';
	import { resolve } from '$app/paths';
	import ErrorBoundary from '#lib/features/errors/ErrorBoundary.svelte';
	import ThemePanel from '#lib/features/settings/ThemePanel.svelte';
	import CallControls from '#lib/features/voice/CallControls.svelte';
	import CallSetupButton from '#lib/features/voice/CallSetupButton.svelte';
	import CameraViewMenu from '#lib/features/voice/CameraViewMenu.svelte';
	import ChatHere from '#lib/features/voice/ChatHere.svelte';
	import TalkButton from '#lib/features/voice/TalkButton.svelte';
	import { unreadCount } from '#lib/features/voice/chat/conversations.ts';
	import { gameCallOf } from '#lib/features/voice/game-call.svelte.ts';
	import GameLead from '#lib/features/shell/GameLead.svelte';
	import GameToolbar from '#lib/features/shell/GameToolbar.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { besidePlacement, rootRem } from '#lib/ui/layout/beside.ts';
	import { PaneChoice } from '#lib/ui/layout/pane-choice.svelte.ts';
	import PaneScreen from '#lib/ui/layout/PaneScreen.svelte';
	import SubjectPane from '#lib/ui/layout/SubjectPane.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import SeatRing, { type RingSeat } from '#lib/ui/seating/SeatRing.svelte';

	/**
	 * The screen of a game with no grim, on the one game screen every game has (Trevor,
	 * 2026-12-22, picked "A Seats round the table"): the players in a ring with the game's own
	 * middle, and what to do now. Where the screen is wide that turn is the pane's first view,
	 * beside the table; on a phone it sits under the ring, so a phone passed round never needs a
	 * tab changed, and the bar along the bottom opens the rest. The game says what each seat
	 * shows, what its middle and its turn hold, and which views it adds (its points).
	 *
	 * In the turn and the middle, `.lead` is a muted line, `.who` a large one, and `.actions` the
	 * buttons at the foot (`.two` for a pair), as on a word game's own screen.
	 */
	interface Props {
		/** The game's name, and one line under it: where the game is up to. */
		name: string;
		status: string;
		/** The game's phase: a new one brings the pane back to the turn. */
		phase: string;
		seats: readonly RingSeat[];
		/** Tapping a seat answers what the turn asks; none while seats only show. */
		onseat?: (seat: number) => void;
		/** The middle of the table; told whether it has a wide table's room. */
		centre?: Snippet<[wide: boolean]>;
		/** What to do now; told whether it is beside a wide table, or under a phone's ring. */
		turn: Snippet<[wide: boolean]>;
		views?: readonly TableView[];
		/** What goes over a seat's token: the player's face, in a room's call (SeatCamera). */
		face?: Snippet<[seat: number, covers: boolean]>;
		/** The people in its room; with it the pane gains Players: these, and the room's chat. */
		people?: Snippet;
		/** The game's own buttons at the top right (Share). */
		tools?: Snippet;
		/** More's Session, in place of New game. */
		session?: Snippet;
		/** The turn's view as the pane names it, when it isn't a turn. */
		turnView?: { label: string; icon: IconSlot };
		testid: string;
	}

	let {
		name,
		status,
		phase,
		seats,
		onseat,
		centre,
		turn,
		views = [],
		face,
		people,
		tools,
		session,
		turnView = { label: t('room.pane.turn'), icon: 'vote' },
		testid
	}: Props = $props();

	// The room's call (Trevor, 2026-12-22: video and audio for all games); none on one device
	// passed round. Your face is on your seat, so your microphone and camera are in the top bar.
	const gameCall = gameCallOf();
	const call = $derived(gameCall?.call);

	type Subject = 'game' | 'players' | 'more';
	// A game's views never change while it is played.
	const choice = new PaneChoice<Subject, string>({
		game: ['turn', ...untrack(() => views).map((v) => v.value)],
		players: ['people', 'chat'],
		more: ['theme', 'session']
	});

	let width = $state(0);
	let height = $state(0);
	const placement = $derived(besidePlacement(width, height, rootRem()));
	const wide = $derived(!!placement);
	$effect.pre(() => {
		choice.beside = placement;
	});
	// A new phase asks something new, so the pane shows it, whatever it was turned to.
	$effect.pre(() => {
		void phase;
		untrack(() => choice.turnTo('turn'));
	});

	const shownViews = $derived(views.filter((v) => wide || !v.wideOnly));

	/** Chat lines this device hasn't read. */
	const unread = $derived(call ? unreadCount(call, call.chatRead) : 0);
	const viewsOf = (
		subject: Subject
	): { value: string; label: string; icon: IconSlot; count?: number }[] =>
		subject === 'more'
			? [
					{ value: 'theme', label: t('settings.theme.title'), icon: 'appearance' },
					{ value: 'session', label: t('room.pane.session'), icon: 'settings' }
				]
			: subject === 'players'
				? [
						{ value: 'people', label: t('room.players.title'), icon: 'players' },
						{ value: 'chat', label: t('voice.chat.title'), icon: 'messages', count: unread }
					]
				: [
						...(wide ? [{ value: 'turn', ...turnView }] : []),
						...shownViews.map(({ value, label, icon }) => ({ value, label, icon }))
					];
	const subjects = $derived<{ value: Subject; label: string; icon: IconSlot; count?: number }[]>([
		...(wide || shownViews.length
			? [
					// A phone's Game holds only what the game adds: one view is named itself.
					!wide && shownViews.length === 1
						? { value: 'game' as const, label: shownViews[0].label, icon: shownViews[0].icon }
						: { value: 'game' as const, label: t('room.pane.game'), icon: 'script' as const }
				]
			: []),
		...(people
			? [
					{
						value: 'players' as const,
						label: t('room.players.title'),
						icon: 'players' as const,
						count: unread
					}
				]
			: []),
		{ value: 'more', label: t('room.pane.more'), icon: 'more' }
	]);
</script>

<svelte:window bind:innerWidth={width} bind:innerHeight={height} />

{#snippet pane()}
	<div class="pane">
		<SubjectPane
			{choice}
			label={t('room.pane.game')}
			{subjects}
			views={viewsOf}
			viewsLabel={(subject) => t('room.pane.views', { subject })}
			hideLoneRail
			testid="{testid}-pane"
		>
			{#snippet panel(view)}
				<div class="view" data-testid="{testid}-view-{view}">
					{#if view === 'turn'}
						<div class="turn">{@render turn(true)}</div>
					{:else if view === 'theme'}
						<ThemePanel bands={['text', 'icons', 'colours']} />
					{:else if view === 'session'}
						<div class="actions">
							{#if session}{@render session()}{:else}<Button icon="add" href={resolve('/new')}
									>{t('word-games.newGame')}</Button
								>{/if}
						</div>
					{:else if view === 'people'}
						{@render people?.()}
					{:else if view === 'chat'}
						<ChatHere />
					{:else}
						{@render views.find((v) => v.value === view)?.content()}
					{/if}
				</div>
			{/snippet}
		</SubjectPane>
	</div>
{/snippet}

{#snippet talkButton()}{#if gameCall}<TalkButton talk={gameCall.talk} />{/if}{/snippet}

<div class="screen" data-testid={testid} data-phase={phase}>
	<PaneScreen
		{placement}
		label={t('room.pane.game')}
		room="calc(100dvh - env(safe-area-inset-bottom))"
		tabs={[{ value: 'board', label: t('room.pane.table'), icon: 'grimoire' }, ...subjects]}
		value={choice.tab}
		onChoose={(tab) => choice.choose(tab)}
		overTop="var(--board-toolbar-height)"
		scroll
		{pane}
		barMiddle={gameCall?.talk.inBar ? talkButton : undefined}
		testid="{testid}-screen"
	>
		<div class="table">
			<GameToolbar label={t('room.pane.game')}>
				<GameLead />
				<div class="title">
					<h1>{name}</h1>
					<p data-testid="{testid}-status">{status}</p>
				</div>
				{#if call}
					<span class="tools">
						<CallControls {call} />
						<CallSetupButton />
						<CameraViewMenu />
					</span>
				{/if}
				{@render tools?.()}
			</GameToolbar>
			<!-- Out of reach while a phone's pane is over it; the toolbar stays in use. -->
			<div class="play" inert={choice.open && !wide}>
				<ErrorBoundary area="grimoire">
					<div class="ring" style:--seats={seats.length}>
						<SeatRing {seats} {onseat} {face} testid="table-seat">
							{#if centre}<div class="middle">{@render centre(wide)}</div>{/if}
						</SeatRing>
					</div>
					{#if !wide}<div class="turn under">{@render turn(false)}</div>{/if}
				</ErrorBoundary>
			</div>
		</div>
	</PaneScreen>
</div>

<style>
	.table {
		display: flex;
		flex-direction: column;
		min-height: var(--panel-room, 100dvh);
	}
	/* Held at the top while a short phone's table scrolls under it. */
	.table > :global(.game-toolbar) {
		position: sticky;
		top: 0;
		z-index: var(--z-raised);
	}
	.tools {
		display: flex;
		flex: none;
		align-items: center;
		gap: var(--menu-gap);
	}
	.title {
		flex: 1;
		min-width: 0;
		line-height: calc(1.2 * var(--line-spacing));
	}
	.title > * {
		overflow: hidden;
		margin: 0;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	h1 {
		color: var(--heading);
		font-family: var(--font-heading);
		font-size: 1.1rem;
	}
	.title > p {
		color: var(--on-surface-muted);
		font-size: 0.85rem;
	}
	.play {
		display: flex;
		flex: 1;
		flex-direction: column;
	}
	/* The ring takes the room the turn leaves, never less than its seats need. Under it is room
	   for the foot seat's own name and mark. */
	.ring {
		position: relative;
		flex: 1;
		min-height: max(20rem, calc(var(--seats) * 1.4rem));
		margin: var(--space-2) var(--space-2) var(--space-6);
	}
	/* A short phone: the turn under the ring fits too. */
	@media (max-height: 40rem) {
		.ring {
			min-height: max(16rem, calc(var(--seats) * 1.4rem));
		}
	}
	.middle,
	.turn {
		display: grid;
		gap: var(--space-3);
	}
	.middle {
		justify-items: center;
		width: 100%;
		container: middle / inline-size;
	}
	.turn.under {
		flex: none;
		padding: 0 var(--space-3) var(--space-3);
	}
	.screen :global(.lead) {
		margin: 0;
		color: var(--on-surface-muted);
		font-size: 1.1rem;
	}
	.screen :global(.who) {
		margin: 0;
		font-size: 1.5rem;
	}
	/* A small ring's middle: the words stay clear of the seats. */
	@container middle (max-width: 11rem) {
		.middle :global(.who) {
			font-size: 1.15rem;
		}
	}
	.screen :global(.actions) {
		display: grid;
		gap: var(--space-2);
	}
	.screen :global(.actions.two) {
		display: flex;
		flex-wrap: wrap;
	}
	/* Side by side, or one under the other where the pane is too narrow for both. */
	.screen :global(.actions.two > *) {
		flex: 1 0 auto;
	}
	/* On a short phone the buttons stay in reach while the table scrolls behind them. */
	.turn.under :global(.actions) {
		position: sticky;
		bottom: var(--space-2);
	}
	/* There they are a bar of their own above the tabs, so what scrolls under them never shows
	   between them. */
	@media (max-height: 40rem) {
		.turn.under :global(.actions) {
			bottom: 0;
			margin: 0 calc(-1 * var(--space-3));
			padding: var(--space-2) var(--space-3);
			background: var(--surface);
		}
		.turn.under {
			padding-bottom: 0;
		}
	}
	/* The pane's own inset, inside each view's scroll box, as a player's (PlayerPane). */
	.pane {
		box-sizing: border-box;
		height: 100%;
		padding: var(--menu-inset) 0 0;
		--pane-gutter: calc(var(--menu-inset) + var(--space-2));
	}
	.view {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		padding: var(--space-2) var(--pane-gutter) var(--space-3);
		scrollbar-gutter: stable;
		overscroll-behavior: contain;
	}
</style>
