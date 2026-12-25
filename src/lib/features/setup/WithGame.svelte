<script lang="ts">
	import Spinner from '#lib/ui/primitives/Spinner.svelte';
	import { onDestroy, type Snippet } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { setupComplete } from '#lib/core/rules/setup/bag-plan.ts';
	import type { GameId } from '#lib/core/model/index.ts';
	import type { OpenGame } from '#lib/features/game/session.svelte.ts';
	import WithSavedGame from '#lib/features/game/WithSavedGame.svelte';
	import { attachRoom, leaveRoomGame, roomHost } from '#lib/features/room/host.svelte.ts';
	import GameCallSound from '#lib/features/voice/GameCallSound.svelte';
	import { followGameCall } from '#lib/features/voice/game-call.svelte.ts';
	import { watchModeration } from '#lib/features/voice/moderation/moderation-notices.svelte.ts';
	import { drawLock } from './draw-lock.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import type { SetupGamePort } from './game-port.ts';
	import { openGamePort } from './open-game-port.ts';

	interface Props {
		gameId: GameId;
		/** The screen's title, shown while the game opens or if it can't, so nothing moves. */
		title: string;
		children: Snippet<[SetupGamePort]>;
		/**
		 * Opens even once the game is set up, for a screen the game itself uses (Special rules,
		 * from Game info: Trevor, 2026-10-23, "seems to do nothing but flash the page").
		 */
		inGame?: boolean;
	}

	let { gameId, title, children, inGame = false }: Props = $props();

	// The room's call goes on while its Storyteller sets the game up (Trevor, 2026-12-22), on
	// every setup screen: their microphone and camera are in the steps' bar (SetupNav).
	const host = roomHost();
	const gameCall = followGameCall(
		() => {
			const socket = host.framed ? undefined : host.voiceSocket;
			return socket && host.code ? { socket, code: host.code } : undefined;
		},
		'host',
		() => host.listing.current?.rules && { rules: host.listing.current.rules },
		() => ({ game: gameId, phase: host.phase.forPlayers(gameId) })
	);
	watchModeration(() => gameCall.call);

	let attached: OpenGame | undefined;
	onDestroy(() => leaveRoomGame(attached));
	async function prepare(open: OpenGame) {
		// A set-up game's bag and selection are closed: back to its grimoire. Checked only on
		// opening, so finishing the draw here doesn't jump away.
		if (!inGame && open.game && setupComplete(open.game)) {
			await goto(resolve('/game/[gameId]', { gameId }), { replaceState: true });
			return undefined;
		}
		// Phones in the room follow the game (and its script) while setup is open.
		attachRoom(open);
		attached = open;
		return openGamePort(open);
	}
</script>

<GameCallSound />
<!-- Opens a saved game for the setup screens (character selection and the draw). -->
<WithSavedGame {gameId} area="setup" {prepare} {children}>
	{#snippet fallback({ kind, message })}
		<Page {title} locked={drawLock.isLocked(gameId)}>
			<p aria-busy={kind === 'loading'} role={kind === 'error' ? 'alert' : undefined}>
				{#if kind === 'loading'}<Spinner />{/if}
				{message}
			</p>
		</Page>
	{/snippet}
</WithSavedGame>
