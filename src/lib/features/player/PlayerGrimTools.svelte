<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { ScriptMeta } from '#lib/core/data/index.ts';
	import type { PublicGameState } from '#lib/core/sync/public-projection.ts';
	import TownGameInfo from '#lib/features/modes/TownGameInfo.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import HideContentsButton from '#lib/ui/primitives/HideContentsButton.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import CameraViewMenu from '#lib/features/voice/CameraViewMenu.svelte';
	import { gameCallOf } from '#lib/features/voice/game-call.svelte.ts';
	import MatchShapeButton from './MatchShapeButton.svelte';
	import { playerSettings } from './player-settings.svelte.ts';

	/**
	 * The Grim tab's own controls, on the town so no strip of the page goes on them (Trevor,
	 * 2026-10-27: "move any controls onto the grim so we remove wasted space"), all in its top
	 * right beside Full screen ("All controls on a player grim should be in the top right, next
	 * to the full screen button"): the eye, the board's shape and, once the Storyteller shares
	 * it, the Final grimoire switch (plan R5); and Game
	 * info, which the corner's name opens too but a phone's corner often has no room for
	 * (Trevor, 2026-10-30). A row only: PlayerGrim places it.
	 */
	interface Props {
		/** The board's shape has arrived, so the town can take it. */
		shaped: boolean;
		/** The Storyteller shared the final grimoire, or gave Grim view: its switch shows. */
		final?: 'final' | 'live';
		showFinal: boolean;
		onFinal: (on: boolean) => void;
		/** Game info for this town, read only (TownGameInfo). */
		info?: {
			meta: ScriptMeta;
			table?: Pick<PublicGameState, 'storytellerName' | 'storyteller' | 'corner'>;
			roomCode?: string;
		};
		/** A players-only game's seat count (plan M55), first in the row. */
		seats?: Snippet;
		/**
		 * The board's shape button; a players-only game has no Storyteller's board to fit, so
		 * none at all there (Trevor, 2026-11-10).
		 */
		matchShape?: boolean;
		/** Placed in the town's top right itself, for a town without Full screen's corner. */
		placed?: boolean;
		/** Placed, the row's size, measured, so the ring of seats keeps clear of it. */
		width?: number;
		height?: number;
	}

	let {
		shaped,
		final,
		showFinal,
		onFinal,
		info,
		seats,
		matchShape = true,
		placed = false,
		width = $bindable(0),
		height = $bindable(0)
	}: Props = $props();
	let infoOpen = $state(false);
	/** In a room's call (online play): where its faces show, beside the eye. */
	const gameCall = gameCallOf();
</script>

<!-- Placed, measured; in Full screen's corner, that corner is measured instead. -->
{#if placed}<div class="placed" bind:clientWidth={width} bind:clientHeight={height}>
		{@render row()}
	</div>{:else}{@render row()}{/if}

{#snippet row()}<div class="grim-tools" data-testid="grim-tools">
		{#if seats}<span class="corner-select">{@render seats()}</span>{/if}
		{#if final}<span class="corner-pill"
				><Toggle
					label={t(final === 'live' ? 'room.watch.title' : 'room.finalGrimoire')}
					checked={showFinal}
					onChange={onFinal}
				/></span
			>{/if}
		{#if gameCall?.call}<span class="corner-button"><CameraViewMenu /></span>{/if}
		<span class="corner-button"
			><HideContentsButton
				hidden={playerSettings.current.hideGuesses}
				onchange={(hideGuesses) => playerSettings.update({ hideGuesses })}
				testid="hide-guesses"
			/></span
		>
		{#if info}<span class="corner-button"
				><IconButton
					icon="info"
					label={t('modes.info.title')}
					aria-haspopup="dialog"
					data-testid="grim-game-info"
					onclick={() => (infoOpen = true)}
				/></span
			>{/if}
		{#if matchShape}<span class="corner-button"><MatchShapeButton disabled={!shaped} /></span>{/if}
	</div>{/snippet}
{#if info}<TownGameInfo
		bind:open={infoOpen}
		meta={info.meta}
		storytellerName={info.table?.storytellerName}
		storyteller={info.table?.storyteller}
		corner={info.table?.corner}
		roomCode={info.roomCode}
	/>{/if}

<style>
	.grim-tools {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}
	/* Where Full screen's corner sits (FullScreenStage), over the seats' layer as it is. */
	.placed {
		position: absolute;
		top: var(--space-2);
		right: var(--space-2);
		z-index: var(--z-above);
	}
	.corner-button {
		border-radius: 50%;
		background: var(--board-bar-background);
	}
	/* A drop-down that reads in words ("7 seats"): a pill as tall as the round buttons beside
	   it, on their backing, with no box of its own (Trevor, 2026-11-06, option C). */
	.corner-select {
		border-radius: var(--radius-full);
		background: var(--board-bar-background);
	}
	.corner-select :global([data-scope='select'][data-part='trigger']) {
		height: var(--tap-target);
		border: none;
		border-radius: var(--radius-full);
		background: transparent;
	}
	/* A switch with its words, on the same backing as the corner's round buttons. */
	.corner-pill {
		padding: 0 var(--space-2);
		border-radius: var(--radius-full);
		background: var(--board-bar-background);
	}
</style>
