<script lang="ts">
	import { swapPlaces, withPlaced } from '#lib/ui/seating/seat-layout.ts';
	import { attachRoom, leaveRoomGame, roomHost } from '#lib/features/room/host.svelte.ts';
	import { followHostCall } from '#lib/features/room/host-call.svelte.ts';
	import CallAudio from '#lib/features/voice/CallAudio.svelte';
	import TalkAskCard from '#lib/features/voice/talks/TalkAskCard.svelte';
	import CallSetup from '#lib/features/voice/CallSetup.svelte';
	import LiveMark from '#lib/features/voice/LiveMark.svelte';
	import RecordYou from '#lib/features/voice/recording/RecordYou.svelte';
	import StreamedYou from '#lib/features/voice/streaming/StreamedYou.svelte';
	import { followSampleCall } from './hosting/sample-call.svelte.ts';
	import { openBoardPlaces } from '#lib/features/room/host-seating.ts';
	import { onDestroy } from 'svelte';
	import { resolve } from '$app/paths';
	import type { GameId } from '#lib/core/model/index.ts';
	import ErrorBoundary from '#lib/features/errors/ErrorBoundary.svelte';
	import { provideCharacters } from '#lib/features/characters/character-context.ts';
	import type { OpenGame } from '#lib/features/game/session.svelte.ts';
	import WithSavedGame from '#lib/features/game/WithSavedGame.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { drawLock } from '#lib/features/setup/draw-lock.svelte.ts';
	import PinDialog from '#lib/features/setup/PinDialog.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Spinner from '#lib/ui/primitives/Spinner.svelte';
	import NavMenuButton from '#lib/features/shell/NavMenuButton.svelte';
	import { Grimoire } from './grimoire.svelte.ts';
	import HostWaitingRoom from '#lib/features/waiting-room/HostWaitingRoom.svelte';
	import GrimoireBoard from './GrimoireBoard.svelte';
	import PlayersDialog from '#lib/features/grimoire/hosting/PlayersDialog.svelte';

	interface Props {
		gameId: GameId;
	}

	let { gameId }: Props = $props();

	let grimoire = $state<Grimoire>();
	// While this game's draw is locked, players hold the phone: the board stays hidden behind
	// the Storyteller PIN (Trevor, 2026-10-19).
	const locked = $derived(drawLock.isLocked(gameId));
	let pinOpen = $state(false);
	// Online play's call (features/room/host-call.svelte.ts).
	const sampleCall = followSampleCall(() => grimoire?.open.game);
	const gameCall = followHostCall(() => grimoire?.open, { sample: () => sampleCall.current });
	// Badges on the board, night and day name the script's homebrew characters, not their ids.
	provideCharacters(() => grimoire?.open.characters);

	onDestroy(() => leaveRoomGame(grimoire?.open));
	function prepare(open: OpenGame) {
		const board = new Grimoire(open);
		// Phones in this device's live room follow the open game (a no-op without a room), and
		// viewers of the view-only link see this board's seats and reminders where they are.
		attachRoom(open, () => ({
			layout: board.layout,
			reminderSpots: board.reminderSpots,
			copies: [...board.copies],
			starts: board.starts
		}));
		// Phones moving their seats while seating is open (Trevor, 2026-10-31).
		openBoardPlaces(open.game.gameId, {
			place: (seatId, point) => board.setLayout(withPlaced(board.layout, seatId, point)),
			swap: (a, b) => board.setLayout(swapPlaces(board.layout, a, b))
		});
		grimoire = board;
		return grimoire;
	}
</script>

<WithSavedGame {gameId} area="grimoire" {prepare}>
	{#snippet children(board: Grimoire)}
		{#if locked}
			<main class="message locked" data-testid="board-locked">
				<h1>{t('setup.lock.boardTitle')}</h1>
				<p>{t('setup.lock.boardBody')}</p>
				<div class="actions">
					<Button href={resolve('/game/[gameId]/draw', { gameId })} icon="back"
						>{t('setup.lock.backToDraw')}</Button
					>
					<Button variant="accent" icon="lock" onclick={() => (pinOpen = true)}
						>{t('setup.lock.unlock')}</Button
					>
				</div>
			</main>
			<PinDialog bind:open={pinOpen} {gameId} />
		{:else}
			<ErrorBoundary area="grimoire">
				<!-- No box of its own: only marks the board page for its scroll lock below. -->
				<main class="board-page">
					<h1 class="visually-hidden">{board.game.script.meta?.name ?? t('common.board')}</h1>
					<GrimoireBoard grimoire={board} />
				</main>
				{#if gameCall.call}<TalkAskCard call={gameCall.call} />{/if}
				<!-- Players, their notes, messages and reported pictures, from ⋯ (Trevor, 2026-10-29). -->
				<PlayersDialog game={board.open} run={(command) => board.run(command)} />
				{#if gameCall.call}<CallAudio call={gameCall.call} /><RecordYou
						call={gameCall.call}
					/><StreamedYou call={gameCall.call} /><LiveMark floating />{/if}
				<CallSetup {gameCall} />
				{#if roomHost().waiting.inside}<HostWaitingRoom />{/if}
			</ErrorBoundary>
		{/if}
	{/snippet}
	{#snippet fallback({ kind, message })}
		<!-- Centred where the board will be, with ☰ in the toolbar's spot, so the board takes
		     over without the screen jumping (Trevor, 2026-10-31: it could look better). -->
		<main class="opening" aria-busy={kind === 'loading'}>
			<span class="menu-spot"><NavMenuButton /></span>
			{#if kind === 'loading'}<span class="loading"><Spinner testid="game-opening" /></span>{/if}
			<p role={kind === 'error' ? 'alert' : undefined}>{message}</p>
			{#if kind !== 'loading'}
				<Button href={resolve('/')} icon="back">Saved games</Button>
			{/if}
		</main>
	{/snippet}
</WithSavedGame>

<style>
	/* The board fills the screen, so its page never scrolls: on a laptop a scrollbar that a
	   rounding sliver brought in narrowed the board, which took the sliver away again, and the
	   scrollbar flickered in and out (Trevor, 2026-10-30). No room is kept for one either.
	   Only this page: a board shown inside a scrolling page, like the final grimoire on a
	   player's phone, leaves that page free to scroll. */
	.board-page {
		display: contents;
	}
	:global(html:has(.board-page)) {
		overflow: hidden;
		scrollbar-gutter: auto;
	}
	.message {
		max-width: calc(40 * var(--u));
		margin: 0 auto;
		padding: var(--space-5) var(--space-4);
	}
	.opening {
		display: grid;
		place-content: center;
		justify-items: center;
		gap: var(--space-3);
		min-height: 100dvh;
		padding: var(--space-4) var(--page-gutter);
		text-align: center;
	}
	.opening p {
		margin: 0;
		font-size: 1.15rem;
	}
	.opening .loading {
		color: var(--accent);
		--icon-size: calc(3 * var(--u));
	}
	/* Where the board's toolbar puts ☰ (PageMenuButton's spot). */
	.menu-spot {
		position: absolute;
		top: calc(var(--app-top) + var(--menu-inset));
		left: calc(env(safe-area-inset-left) + var(--menu-inset));
	}
	.locked {
		display: grid;
		justify-items: center;
		gap: var(--space-3);
		text-align: center;
	}
	.locked h1 {
		margin: 0;
	}
	.locked p {
		margin: 0;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: var(--space-2);
	}
</style>
