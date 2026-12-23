<script lang="ts">
	import { untrack } from 'svelte';
	import { withNightChoices } from '#lib/core/sync/night-talk.ts';
	import { gameSettings } from '#lib/features/game-settings/game-settings.svelte.ts';
	import type { Communication } from '#lib/core/sync/room-voice.ts';
	import { swapPlaces, withPlaced } from '#lib/ui/seating/seat-layout.ts';
	import { attachRoom, roomHost } from '#lib/features/room/host.svelte.ts';
	import CallAudio from '#lib/features/voice/CallAudio.svelte';
	import CallSetup from '#lib/features/voice/CallSetup.svelte';
	import { followGameCall } from '#lib/features/voice/game-call.svelte.ts';
	import { keepRecordingTimeline } from '#lib/features/voice/recording-timeline.svelte.ts';
	import { HostDesk } from '#lib/features/voice/chat/storyteller-desk.svelte.ts';
	import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
	import { keptFromSpeaking } from '#lib/core/rules/day/kept-from.ts';
	import { twoWay } from '#lib/core/sync/storyteller-chat.ts';
	import { watchModeration } from '#lib/features/voice/moderation/moderation-notices.svelte.ts';
	import { openBoardPlaces } from '#lib/features/room/host-seating.ts';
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
	// Online play's call rides the room's own socket (features/voice); none in an app frame,
	// which never opens a room.
	const host = roomHost();
	const desk = new HostDesk(
		host.inbox,
		() => host.members.map((m) => m.memberId),
		() => host.code
	);
	const gameCall = followGameCall(
		() => {
			const socket = host.framed ? undefined : host.voiceSocket;
			return socket && host.code ? { socket, code: host.code, desk } : undefined;
		},
		'host',
		() => host.listing.current?.rules && { rules: host.listing.current.rules }
	);
	// The Storyteller chat goes one way or both as the game says, at a table or online (with
	// voice, video or chat on); the room is told whenever that changes or it reconnects.
	$effect(() => {
		const rules = rulesetOf(grimoire?.open.game.script).communication;
		desk.twoWay = twoWay(rules, !!gameCall.call?.view);
		if (host.status === 'open') host.inbox.setTwoWay(desk.twoWay);
	});
	// The room's call talks as the game says (its communication part), and keeps a game's dead
	// silent when its death part says they may not speak (Werewolf), and a player a reminder keeps
	// from speaking today. The Storyteller's choices for the night go over the game's (Room
	// Settings, Trevor 2026-12-23). The room holds them with only chat on, and with no call service.
	const callRules = $derived.by(() => {
		const call = gameCall.call;
		if (!call || !(call.on || call.chatOn) || call.status === 'connecting') return '';
		const ruleset = rulesetOf(grimoire?.open.game.script);
		const silentSeats = grimoire
			? keptFromSpeaking(grimoire.open.game, grimoire.open.characters)
			: [];
		return JSON.stringify({
			rules: withNightChoices(ruleset.communication, gameSettings.of(gameId).atNight),
			deadSpeak: ruleset.death.speak,
			silentSeats
		});
	});
	$effect(() => {
		if (!callRules) return;
		const { rules, deadSpeak, silentSeats } = JSON.parse(callRules) as {
			rules: Communication;
			deadSpeak: boolean;
			silentSeats: string[];
		};
		untrack(() =>
			gameCall.call?.control({
				type: 'voice-communication',
				rules,
				...(deadSpeak ? {} : { deadSpeak: false }),
				...(silentSeats.length > 0 ? { silentSeats } : {})
			})
		);
	});
	// The captions' models spell the script's characters right (call-captions.svelte.ts).
	const captionWords = $derived.by(() => {
		const call = gameCall.call;
		if (!call?.on || call.status !== 'in' || !call.captions.state.available) return '';
		return JSON.stringify([...(grimoire?.open.characters.values() ?? [])].map((c) => c.name));
	});
	$effect(() => {
		if (!captionWords) return;
		untrack(() => gameCall.call?.captions.spell(JSON.parse(captionWords) as string[]));
	});
	watchModeration(() => gameCall.call);
	// A recording of the call (test builds) gets the game's timeline beside its voices.
	keepRecordingTimeline(
		() => gameCall.call,
		() => grimoire?.open.session.log.entries
	);
	// Badges on the board, night and day name the script's homebrew characters, not their ids.
	provideCharacters(() => grimoire?.open.characters);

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
				<div class="board-page"><GrimoireBoard grimoire={board} /></div>
				<!-- Players, their notes, messages and reported pictures, from ⋯ (Trevor, 2026-10-29). -->
				<PlayersDialog game={board.open} run={(command) => board.run(command)} />
				{#if gameCall.call}<CallAudio call={gameCall.call} />{/if}
				<CallSetup {gameCall} />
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
