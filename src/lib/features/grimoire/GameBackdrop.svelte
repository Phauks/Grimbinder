<script lang="ts">
	import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
	import type { Game } from '#lib/core/model/index.ts';
	import type { PublicLook } from '#lib/core/sync/public-projection.ts';
	import type { Layer } from '#lib/core/backgrounds/layers.ts';
	import { roomBackgroundText } from '#lib/core/sync/room-background.ts';
	import { roomImagePath } from '#lib/core/sync/room-images.ts';
	import {
		backgroundFor,
		drawnLayers,
		shownChoice,
		type BackgroundChoice
	} from '#lib/features/board/backgrounds.ts';
	import BoardBackdrop from '#lib/features/board/BoardBackdrop.svelte';
	import { boardBackground } from '#lib/features/board/board-background.svelte.ts';
	import { boardLooks } from '#lib/features/board/board-looks.svelte.ts';
	import { roomBackground } from '#lib/features/board/room-background.svelte.ts';
	import { drawnLook, lookOf } from '#lib/features/board/shared-look.ts';
	import { gameCallOf } from '#lib/features/voice/game-call.svelte.ts';
	import { customGames } from '#lib/features/modes/custom-games.svelte.ts';

	/**
	 * The game's background on the board: the choice kept on this device for this game (or all
	 * games), the script's own image, or the one the game brings, and the Board and tokens setting that changes it.
	 */
	interface Props {
		game: Game;
		/** The script's logo, offered as a background choice. */
		logo?: string;
		/**
		 * Someone else's board (Grim view, a finished grimoire): drawn on the look its
		 * Storyteller shared, never this device's own background (Trevor, 2026-10-26).
		 */
		watched?: { look?: PublicLook; room?: string };
		/** Told the look this board shows, and its picture or its layers with their file, for every shared grim of the game. */
		onlook?: (look: PublicLook, file?: Blob, layers?: readonly Layer[]) => void;
		/**
		 * The grim cover's copy of the board's background (Trevor, 2026-11-16: the cover shows
		 * the game's background): only drawn, so it never takes Settings' link from the board.
		 */
		cover?: boolean;
		/** It is night in the game (BoardBackdrop). */
		night?: boolean;
	}

	let { game, logo, watched, onlook, cover = false, night = false }: Props = $props();
	/** In one of the room's places, the Storyteller's board shows its background too (plan M231). */
	const gameCall = gameCallOf();

	// ── Background: an image of the Storyteller's own, kept on this device ──
	let chosen = $state.raw<BackgroundChoice>({ kind: 'none' });
	let backgroundRead = $state(0);
	/**
	 * Read again only when the game or the choice changes. Every command replaces `game`, so
	 * an effect reading `game.gameId` itself ran after each one (a ghost vote too) and made a
	 * new image link, and the image flashed while it loaded again (Trevor, 2026-10-23).
	 */
	const backgroundGameId = $derived(game.gameId);
	$effect(() => {
		void backgroundRead;
		const gameId = backgroundGameId;
		backgroundFor(gameId)
			.then((choice) => {
				if (backgroundGameId === gameId) chosen = choice;
			})
			.catch(() => (chosen = { kind: 'none' }));
	});
	/** The one the game brings, from its file in the Library. */
	const rulesetId = $derived(rulesetOf(game.script).id);
	const gameOwn = $derived(customGames.playable.find((g) => g.id === rulesetId)?.background);
	const background = $derived(shownChoice(chosen, gameOwn));
	/** The script's own background, only when it is a web link. */
	const scriptBackground = $derived(
		/^https:\/\//.test(game.script.meta?.background ?? '')
			? game.script.meta?.background
			: undefined
	);
	// Chosen in Board and tokens, for this game or all (Trevor, 2026-10-18).
	$effect(() => {
		if (cover) return;
		return boardBackground.set({
			get gameId() {
				return game.gameId;
			},
			get scriptImage() {
				return scriptBackground;
			},
			get scriptLogo() {
				return logo;
			},
			get scriptName() {
				return game.script.meta?.name;
			},
			get gameOwn() {
				return gameOwn;
			},
			get current() {
				return chosen;
			},
			onChange: () => (backgroundRead += 1)
		});
	});
	let backgroundUrl = $state<string | undefined>();
	$effect(() => {
		if (background.kind === 'image') {
			const url = URL.createObjectURL(background.image);
			backgroundUrl = url;
			return () => URL.revokeObjectURL(url);
		}
		backgroundUrl = background.kind === 'script' ? scriptBackground : undefined;
	});
	/** What the room holds of the background, kept while the background is, so it goes up once. */
	const forRoom = $derived(
		background.kind === 'image'
			? background.image
			: background.kind === 'layers'
				? new Blob([roomBackgroundText(background.layers)], { type: 'application/json' })
				: undefined
	);
	$effect(() => {
		if (!watched)
			onlook?.(lookOf(background, boardLooks.current), forRoom, drawnLayers(background));
	});
	const shared = $derived(watched && drawnLook(watched.look));
</script>

{#if shared}
	<BoardBackdrop
		url={shared.image && watched?.room
			? roomImagePath(watched.room, shared.image)
			: shared.script
				? scriptBackground
				: undefined}
		layers={roomBackground.of(watched?.room, shared.layers)}
		vignette={shared.vignette}
		{cover}
		{night}
	/>
{:else}
	<BoardBackdrop
		url={gameCall?.placeLook ? undefined : backgroundUrl}
		layers={gameCall?.placeLook ?? drawnLayers(background)}
		vignette={boardLooks.current.vignette ? boardLooks.current.vignetteStrength : undefined}
		{cover}
		{night}
	/>
{/if}
