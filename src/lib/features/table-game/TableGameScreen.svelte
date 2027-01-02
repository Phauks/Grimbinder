<script lang="ts" module>
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
	import type { RingSeat } from '#lib/ui/seating/SeatRing.svelte';

	/** A view a game adds to its Game subject, after its turn (points, a list of places). */
	export interface TableView {
		value: string;
		label: string;
		icon: IconSlot;
		/** Told whether the pane is beside the board, in a column that can be wider. */
		content: Snippet<[beside: boolean]>;
		/** It shows a page to read, from edge to edge; `wide` gives it a page's width too. */
		page?: 'usual' | 'wide';
		/** Only beside a wide table; a phone shows it under the ring instead. */
		wideOnly?: boolean;
		/** Only on a phone; beside a wide table it is part of the turn. */
		phoneOnly?: boolean;
		/** Not there now; it may come while the game is played, so last in the list. */
		away?: boolean;
		/** Things in it that are new to this person. */
		count?: number;
	}

	/** A player in the ring. */
	export interface TableSeat extends RingSeat {
		/**
		 * Whose face goes on it in a call (SeatCamera's seat), where that isn't its place in the
		 * ring: their seat's number in Two Cabins, whose ring shows one room's players.
		 */
		seat?: number | string;
	}
</script>

<script lang="ts">
	import { untrack, type ComponentProps, type Snippet } from 'svelte';
	import { resolve } from '$app/paths';
	import type ThemePanelType from '#lib/features/settings/ThemePanel.svelte';
	import ErrorBoundary from '#lib/features/errors/ErrorBoundary.svelte';
	import ActionList from '#lib/ui/primitives/ActionList.svelte';
	import ActionRow from '#lib/ui/primitives/ActionRow.svelte';
	import CloseRoom from '#lib/features/room/CloseRoom.svelte';
	import { roomHost } from '#lib/features/room/host.svelte.ts';
	import TablePeople from '#lib/features/room/TablePeople.svelte';
	import GameLead from '#lib/features/shell/GameLead.svelte';
	import GameLogo from '#lib/features/shell/GameLogo.svelte';
	import { navDrawer } from '#lib/features/shell/nav-drawer.svelte.ts';
	import GameToolbar from '#lib/features/shell/GameToolbar.svelte';
	import CallBeside from '#lib/features/voice/CallBeside.svelte';
	import CallControls from '#lib/features/voice/CallControls.svelte';
	import { callTrouble } from '#lib/features/voice/call-state.ts';
	import CaptionsStrip from '#lib/features/voice/CaptionsStrip.svelte';
	import ChatHere from '#lib/features/voice/ChatHere.svelte';
	import { unreadCount } from '#lib/features/voice/chat/conversations.ts';
	import { provideOpenChat } from '#lib/features/voice/chat/open-chat.ts';
	import { gameCallOf } from '#lib/features/voice/game-call.svelte.ts';
	import ScreenMiddle from '#lib/features/voice/ScreenMiddle.svelte';
	import SeatCamera from '#lib/features/voice/SeatCamera.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { besidePlacement, rootRem, SIDE_BY_MENU } from '#lib/ui/layout/beside.ts';
	import { PaneChoice } from '#lib/ui/layout/pane-choice.svelte.ts';
	import PaneButtons from '#lib/ui/layout/PaneButtons.svelte';
	import PaneScreen from '#lib/ui/layout/PaneScreen.svelte';
	import SubjectPane from '#lib/ui/layout/SubjectPane.svelte';
	import type { MiddlePart } from '#lib/ui/seating/ring-room.ts';
	import SeatRing from '#lib/ui/seating/SeatRing.svelte';
	import { whenChanged } from '#lib/ui/when-changed.svelte.ts';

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
		/** It is night in the game, for the logo's moons. */
		night?: boolean;
		seats: readonly TableSeat[];
		/** Tapping a seat answers what the turn asks; none while seats only show. */
		onseat?: (seat: number) => void;
		/** The middle of the table; told whether it has a wide table's room. */
		centre?: Snippet<[wide: boolean]>;
		/**
		 * A shared screen may take the middle's place, for those who have it there: only where the
		 * middle has nothing the game needs. Any other game has it over the table.
		 */
		screenInCentre?: boolean;
		/**
		 * On a phone, in the ring's place while the middle needs all of its width (a drawing drawn
		 * by finger). A wide table keeps its ring and middle.
		 */
		stage?: Snippet;
		/**
		 * All of the room under the top bar on every screen, in place of the ring and what is under
		 * it (the open table, whose people are a row of its own). It fits the room it is given, so
		 * nothing scrolls. The turn is then only the pane's, beside a wide one.
		 */
		board?: Snippet<[wide: boolean]>;
		/**
		 * This player's own cards, along the foot of the table on every screen (Trevor, 2027-01-01,
		 * picked "A. Along the foot of the board"). The ring takes the room they leave, so nothing
		 * scrolls, and the turn is then only the pane's, beside a wide one.
		 */
		hand?: Snippet<[wide: boolean]>;
		/** On a phone, between the ring and the hand: a board too wide for the ring's middle. */
		under?: Snippet;
		/** What lies at a seat's corner (SeatRing's `corner`). */
		corner?: Snippet<[seat: number, small: boolean]>;
		/** What the middle is made of at a width (SeatRing's `centreFit`), told as `centre` is. */
		centreFit?: (width: number, wide: boolean) => readonly MiddlePart[];
		/** What a seat has put down in front of it, and how wide (SeatRing's `down`). */
		down?: Snippet<[seat: number]>;
		downWide?: number;
		/** The game's own buttons in the top bar. */
		tools?: Snippet;
		/** What to do now; told whether it is beside a wide table, or under a phone's ring. */
		turn: Snippet<[wide: boolean]>;
		views?: readonly TableView[];
		/**
		 * The people in its room, in place of a party game's own list (TablePeople). A game in a
		 * room always has Players, with these and the room's chat; one phone passed round has none.
		 */
		people?: Snippet;
		/** More's Session, ActionLists in place of New game's and Close room's. */
		session?: Snippet;
		/** What of the theme shows on this table, in the pane's Theme. */
		themeBands?: ComponentProps<typeof ThemePanelType>['bands'];
		/** The turn's view as the pane names it, when it isn't a turn. */
		turnView?: { label: string; icon: IconSlot };
		/** Beside the table the pane starts on the chat, where this screen is mostly for talking. */
		startOnChat?: boolean;
		testid: string;
	}

	let {
		name,
		status,
		phase,
		night,
		seats,
		onseat,
		centre,
		screenInCentre = false,
		stage,
		board,
		hand,
		under,
		corner,
		centreFit,
		down,
		downWide,
		tools,
		turn,
		views = [],
		people,
		session,
		themeBands = ['text', 'book', 'icons', 'colours'],
		turnView = { label: t('room.pane.turn'), icon: 'vote' },
		startOnChat = false,
		testid
	}: Props = $props();

	type Subject = 'game' | 'players' | 'more';
	// Which views a game has never changes while it is played, only whether one is there.
	const choice = new PaneChoice<Subject, string>(
		{
			game: ['turn', ...untrack(() => views).map((v) => v.value)],
			players: ['people', 'chat', 'transcript', 'call'],
			more: ['theme', 'session']
		},
		{ key: 'table', stay: ['theme', 'session'] }
	);
	if (untrack(() => startOnChat)) choice.turnTo('chat');
	/** A chat to open in the pane, from someone's row. */
	let chatWith = $state<string>();
	provideOpenChat((id) => {
		chatWith = id;
		choice.show('chat');
	});

	let screenWidth = $state(0);
	let height = $state(0);
	/** What the app's sidebar leaves beside the Room; the whole screen in a game. */
	let ownWidth = $state(0);
	const width = $derived(ownWidth || screenWidth);
	const placement = $derived(
		choice.placed(
			besidePlacement(width, height, rootRem(), navDrawer.beside ? SIDE_BY_MENU : undefined)
		)
	);
	const wide = $derived(!!placement);
	/** The pane shows beside the table; closed to its tabs, the turn goes where a phone has it. */
	const beside = $derived(wide && !choice.shut);
	$effect.pre(() => {
		choice.beside = placement;
	});
	// A page to read has a width of its own, for as long as it shows.
	$effect(() => {
		const page = views.find((view) => view.page === 'wide' && choice.shows(view.value));
		return page && choice.layout.readPage(page.value);
	});
	// A new phase asks something new, so the pane shows it, whatever it was turned to.
	whenChanged(
		() => phase,
		() => choice.turnTo('turn')
	);

	// The room's call (Trevor, 2026-12-22: "We want video and Audio for all games"); none on one
	// device passed round. Everyone's face is on their seat, yours too. Your microphone and camera
	// are in the top bar beside the pane, and in the middle of a phone's bottom bar, as on every
	// game screen. The seats grow for faces only while there is a call to show.
	const host = roomHost();
	const gameCall = gameCallOf();
	const call = $derived(gameCall?.call);
	const faces = $derived(!!call?.on && !!gameCall?.onSeats.size);
	/** A place in the ring as the call names it. */
	const callSeat = (at: number) => String(seats[at]?.seat ?? at);
	const shownSeats = $derived(
		gameCall?.slowSeats.length
			? seats.map((seat, at) => ({ ...seat, slow: gameCall.slowSeats.includes(callSeat(at)) }))
			: seats
	);

	/** The table fits its room, and nothing on it scrolls. */
	const fits = $derived(!!board || !!hand);
	const isPage = (view: string) => !!views.find(({ value }) => value === view)?.page;
	const shownViews = $derived(views.filter((v) => !v.away && (wide ? !v.phoneOnly : !v.wideOnly)));

	const news = $derived(shownViews.reduce((sum, { count = 0 }) => sum + count, 0));

	/** Chat lines this device hasn't read. */
	const unread = $derived(call ? unreadCount(call, call.chatRead) : 0);
	/** Who waits to be let in, on the device that runs the room. */
	const outside = $derived(gameCall?.holdsSwitches ? host.waiting.people.length : 0);
	/** One mark on the Call view while something stops this device from being heard or seen. */
	const trouble = $derived(callTrouble(call) ? 1 : 0);
	const viewsOf = (
		subject: Subject
	): { value: string; label: string; icon: IconSlot; count?: number; warn?: boolean }[] =>
		subject === 'more'
			? [
					{ value: 'theme', label: t('settings.theme.title'), icon: 'appearance' },
					{ value: 'session', label: t('room.pane.session'), icon: 'settings' }
				]
			: subject === 'players'
				? [
						{
							value: 'people',
							label: t('room.players.title'),
							icon: 'players',
							count: outside
						},
						{ value: 'chat', label: t('voice.chat.title'), icon: 'messages', count: unread },
						// Nothing said in a waiting room is written down, so it has no Transcript.
						...(gameCall && !call?.waitingRoom
							? [
									{
										value: 'transcript',
										label: t('voice.transcript.title'),
										icon: 'transcript' as const
									}
								]
							: []),
						...(gameCall
							? [
									{
										value: 'call',
										label: t('voice.call.title'),
										icon: 'callOpen' as const,
										count: trouble,
										warn: true
									}
								]
							: [])
					]
				: [
						...(wide ? [{ value: 'turn', ...turnView }] : []),
						...shownViews.map(({ value, label, icon, count }) => ({ value, label, icon, count }))
					];
	const subjects = $derived<
		{ value: Subject; label: string; icon: IconSlot; count?: number; warn?: boolean }[]
	>([
		...(wide || shownViews.length
			? [
					// A phone's Game holds only what the game adds: one view is named itself.
					!wide && shownViews.length === 1
						? {
								value: 'game' as const,
								label: shownViews[0].label,
								icon: shownViews[0].icon,
								count: news
							}
						: {
								value: 'game' as const,
								label: t('room.pane.game'),
								icon: 'script' as const,
								count: news
							}
				]
			: []),
		...(people || gameCall
			? [
					{
						value: 'players' as const,
						label: t('room.players.title'),
						icon: 'players' as const,
						count: unread + outside + trouble,
						warn: trouble > 0
					}
				]
			: []),
		{ value: 'more', label: t('room.pane.more'), icon: 'more' }
	]);
</script>

<svelte:window bind:innerWidth={screenWidth} bind:innerHeight={height} />

{#snippet seatFace(at: number, covers: boolean)}<SeatCamera
		seatId={callSeat(at)}
		{covers}
	/>{/snippet}

{#snippet pane(only?: string)}
	<div class="pane" class:out={only} data-at={only || choice.own.out ? undefined : placement}>
		<SubjectPane
			{only}
			{choice}
			label={t('room.pane.game')}
			{subjects}
			views={viewsOf}
			viewsLabel={(subject) => t('room.pane.views', { subject })}
			hideLoneRail
			testid="{testid}-pane"
		>
			{#snippet panel(view)}
				<div
					class="view"
					{@attach moreGlow}
					class:fills={view === 'chat' || view === 'transcript' || isPage(view)}
					class:words={!['theme', 'people', 'chat', 'transcript', 'call'].includes(view) &&
						!isPage(view)}
					data-testid="{testid}-view-{view}"
				>
					{#if view === 'turn'}
						<div class="turn">{@render turn(true)}</div>
					{:else if view === 'theme'}
						{#await import('#lib/features/settings/ThemePanel.svelte') then { default: ThemePanel }}
							<ThemePanel bands={themeBands} />
						{/await}
					{:else if view === 'session'}
						{#if session}{@render session()}{:else}
							<ActionList title={t('room.pane.game')}>
								<ActionRow icon="add" label={t('word-games.newGame')} href={resolve('/new-game')} />
							</ActionList>
							{#if gameCall?.holdsSwitches}<ActionList title={t('room.lobby.title')}>
									<CloseRoom text={t('room.lobby.closeGame')} />
								</ActionList>{/if}
						{/if}
					{:else if view === 'people'}
						{#if people}{@render people()}{:else}<TablePeople />{/if}
					{:else if view === 'chat'}
						<ChatHere bind:open={chatWith} />
					{:else if view === 'transcript'}
						{#await import('#lib/features/voice/TranscriptView.svelte') then { default: TranscriptView }}
							<TranscriptView />
						{/await}
					{:else if view === 'call'}
						<!-- Off until the room is there to be told: a switch pressed sooner would be lost. -->
						{#await import('#lib/features/voice/CallView.svelte') then { default: CallView }}
							<CallView offline={!!gameCall?.holdsSwitches && host.status !== 'open'} />
						{/await}
					{:else}
						{@render views
							.find((v) => v.value === view)
							?.content(choice.layout.offered && !choice.own.out)}
					{/if}
				</div>
			{/snippet}
		</SubjectPane>
	</div>
{/snippet}

{#snippet title()}
	<h1>{name}</h1>
	<p data-testid="{testid}-status">{status}</p>
{/snippet}
{#snippet captions()}{#if call}<CaptionsStrip {call} />{/if}{/snippet}
{#snippet callButtons()}{#if call}<CallControls {call} bar />{/if}{/snippet}

<main class="screen" bind:clientWidth={ownWidth} data-testid={testid} data-phase={phase}>
	<PaneScreen
		{placement}
		own={choice.own}
		layout={choice.layout}
		label={t('room.pane.game')}
		room="calc(var(--screen-height) - env(safe-area-inset-bottom))"
		tabs={[{ value: 'board', label: t('room.pane.table'), icon: 'grimoire' }, ...subjects]}
		value={choice.tab}
		onChoose={(tab) => choice.choose(tab)}
		overTop="var(--board-toolbar-height)"
		scroll={!fits}
		{pane}
		foot={gameCall?.captioned ? captions : undefined}
		barMiddle={call?.reachable ? callButtons : undefined}
		testid="{testid}-screen"
	>
		<div class="table" class:fits>
			<GameToolbar label={t('room.pane.game')} held>
				<GameLead />
				{#if wide}
					{#if !navDrawer.beside}<GameLogo fixed {night} />{/if}
					<!-- One long bar: the name, then every button (Trevor, 2027-01-02, picked C). -->
					<div class="long" data-frame="long">
						<div class="title wide">{@render title()}</div>
						{@render tools?.()}
						{#if call?.reachable}<CallControls {call} />{/if}
						<PaneButtons {choice} />
					</div>
				{:else}
					<div class="title" data-frame="words">{@render title()}</div>
					<!-- A phone's bar gives the game's name its room first, and the logo what is left. -->
					{#if tools}{@render tools()}{:else}<GameLogo end {night} />{/if}
				{/if}
			</GameToolbar>
			<!-- Out of reach while a phone's pane is over it; the toolbar stays in use. -->
			<div class="play" inert={choice.open && !wide}>
				<ErrorBoundary area="grimoire">
					{#if board}{@render board(beside)}{:else if stage && !wide}
						<div class="stage words">{@render stage()}</div>
					{:else}
						<div class="ring" style:--seats={seats.length}>
							<CallBeside middle={screenInCentre}>
								<SeatRing
									seats={shownSeats}
									{onseat}
									face={faces ? seatFace : undefined}
									{down}
									{downWide}
									{corner}
									centreFit={centreFit && ((room) => centreFit(room, wide))}
									testid="table-seat"
								>
									{#if call && screenInCentre && gameCall?.screenInMiddle}
										<div class="middle screen" data-tall-middle={!wide || undefined}>
											<ScreenMiddle {call} />
										</div>
									{:else if centre}<div class="middle words">{@render centre(wide)}</div>{/if}
								</SeatRing>
							</CallBeside>
						</div>
					{/if}
					{#if under && !wide}<div class="hand">{@render under()}</div>{/if}
					{#if hand}<div class="hand">{@render hand(beside)}</div>
					{:else if !beside && !board}<div class="turn under words">{@render turn(false)}</div>{/if}
				</ErrorBoundary>
			</div>
		</div>
	</PaneScreen>
</main>

<style>
	.table {
		display: flex;
		flex-direction: column;
		min-height: var(--panel-room, var(--screen-height));
	}
	.table.fits {
		height: var(--panel-room, var(--screen-height));
		min-height: 0;
	}
	.fits .play {
		min-height: 0;
	}
	.title {
		min-width: 0;
		line-height: calc(1.2 * var(--line-spacing));
	}
	.fits .title {
		flex: 1;
	}
	.long {
		display: flex;
		flex: 1;
		align-items: center;
		min-width: 0;
	}
	/* The status beside the name after a line, or under it where the two don't fit: the line then
	   falls outside the box, which cuts it off. */
	.title.wide {
		--apart: var(--space-3);
		display: flex;
		flex: 1;
		flex-wrap: wrap;
		align-items: center;
		align-content: center;
		overflow: hidden;
		margin-inline: var(--space-4) var(--space-2);
	}
	.title.wide > * {
		max-width: 100%;
	}
	.title.wide > h1 {
		margin-inline-end: calc(2 * var(--apart));
	}
	.title.wide > p {
		margin-inline-start: calc(-1 * var(--apart)); /* overlap-ok: the name keeps this room for it */
		padding-inline-start: var(--apart);
		box-shadow: inset 1px 0 0 var(--frame-seam); /* px-ok: a hairline */
		color: var(--on-surface);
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
		display: grid;
		position: relative;
		flex: 1;
		--board-least: max(16rem, calc(var(--seats) * 1.4rem));
		min-height: var(--board-least);
		margin: var(--space-2) var(--space-2) var(--space-6);
	}
	/* A middle that needs height, such as the Room's QR code. */
	.ring:has(:global([data-tall-middle])) {
		--board-least: max(24rem, calc(var(--seats) * 1.4rem));
	}
	/* Less by the height of a field with its label, which is under the ring then (PartyTable). */
	.ring:has(:global([data-tall-middle='low'])) {
		--board-least: max(18.5rem, calc(var(--seats) * 1.4rem));
	}
	/* Nothing in the middle: the ring gives its room to the turn, so a short phone shows it all. */
	.ring:not(:has(:global(.middle > *))) {
		--board-least: max(12rem, calc(var(--seats) * 1.4rem));
	}
	/* A call's faces in a row under the ring add their height, so its seats keep theirs. */
	.ring:has(:global([data-faces-below])) {
		min-height: min-content;
	}
	/* Over a hand of cards the ring fits what is left, however short the screen. */
	.fits .ring {
		min-height: 0;
	}
	.hand {
		flex: none;
	}
	.stage {
		display: grid;
		flex: 1;
		align-content: center;
		gap: var(--space-3);
		padding: var(--space-3);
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
	/* No taller than the seats over and under it leave, its name and buttons counted. */
	.middle.screen {
		width: min(100%, calc((var(--centre-height) - 2 * var(--tap-target)) * 16 / 9));
	}
	.turn.under {
		flex: none;
		padding: 0 var(--space-3) var(--space-3);
	}
	/* The game's own words only: the people, the chat and the theme have styles of their own. */
	.words :global(.lead) {
		margin: 0;
		color: var(--on-surface-muted);
		font-size: 1.1rem;
	}
	.words :global(.who) {
		margin: 0;
		font-size: 1.5rem;
	}
	/* A small ring's middle: the words stay clear of the seats. */
	@container middle (max-width: 11rem) {
		.middle :global(.who) {
			font-size: 1.15rem;
		}
	}
	.words :global(.actions) {
		display: grid;
		gap: var(--space-2);
	}
	.words :global(.actions.two) {
		display: flex;
		flex-wrap: wrap;
	}
	/* Side by side, or one under the other where the pane is too narrow for both. */
	.words :global(.actions.two > *) {
		flex: 1 0 auto;
	}
	/* On a phone the buttons stay in reach as a bar of their own above the tabs, so what scrolls
	   under them never shows between them. */
	.turn.under :global(.actions) {
		position: sticky;
		bottom: 0;
		margin: 0 calc(-1 * var(--space-3));
		padding: var(--space-2) var(--space-3);
		background: var(--surface);
	}
	.turn.under {
		padding-bottom: 0;
	}
	/* The pane's own inset, inside each view's scroll box, as a player's (PlayerPane). */
	.pane {
		box-sizing: border-box;
		height: 100%;
		padding: var(--pane-top, var(--menu-inset)) 0 0;
		--pane-gutter: calc(var(--menu-inset) + var(--space-2));
	}
	/* Beside the table its inset is the gutter's, as on every game's screen (BoardPane). */
	.pane[data-at='side'] {
		margin-inline-start: calc(-1 * var(--space-3));
	}
	/* A page of a panel's own is inset already (PanelBook). */
	.pane.out {
		padding-top: 0;
	}
	.view {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		padding: var(--space-2) var(--pane-gutter) var(--space-3);
		scrollbar-gutter: stable;
		overscroll-behavior: contain;
	}
	/* The chat and the Transcript scroll their own lines, from edge to edge (PlayerPane). */
	.view.fills {
		padding: 0;
		overflow: hidden;
		scrollbar-gutter: auto;
	}
</style>
