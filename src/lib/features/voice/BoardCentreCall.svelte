<script lang="ts">
	import { heldOf } from '#lib/core/sync/room-voice-moderation.ts';
	import { STORYTELLER } from '#lib/core/sync/room-voice.ts';
	import { callFaces, ownFace } from './call-faces.ts';
	import { callSettings } from './call-settings.svelte.ts';
	import { facesOf } from './faces-of.ts';
	import CallFaceView from './CallFaceView.svelte';
	import OwnFace from './OwnFace.svelte';
	import { gameCallOf } from './game-call.svelte.ts';

	/**
	 * The middle of the board in the On the seats view (Trevor's pick, 2026-12-17: "A"): the
	 * Storyteller's face, who has no seat, and your own with your microphone and camera on it
	 * ("controls for yourself should be on your video"). On the Storyteller's own board, only
	 * theirs. Everyone else is on their seat (SeatCamera). Its parent is the board's own box,
	 * positioned; it moves nothing beneath it. Nothing without a call (a game with no room).
	 */
	const gameCall = gameCallOf();
	const call = $derived(gameCall?.call);
	const shown = $derived(call?.on === true && callSettings.current.view === 'seats');
	const storyteller = $derived(
		call && callFaces(facesOf(call), false).find((face) => face.id === STORYTELLER)
	);
	const own = $derived(call && ownFace(facesOf(call)));
</script>

{#if call && own && shown}
	<div class="centre" data-testid="board-centre-call">
		{#if storyteller}
			<span class="tile"
				><CallFaceView
					face={storyteller}
					speaking={call.speaking.includes(STORYTELLER)}
					{...heldOf(call.moderation, STORYTELLER)}
				/></span
			>
		{/if}
		<span class="tile"><OwnFace {call} face={own} /></span>
	</div>
{/if}

<style>
	.centre {
		position: absolute;
		inset-block-start: 50%;
		inset-inline-start: 50%;
		translate: -50% -50%;
		display: flex;
		gap: var(--space-1);
		z-index: var(--z-above);
		pointer-events: none;
	}
	/* Each as wide as two of its own buttons and a gap at least (with room for a circle's
	   curve), a quarter of the board at most; its frame's shape sets its height. */
	.tile {
		inline-size: clamp(calc(3 * var(--tap-target)), 24cqmin, 24vmin);
		pointer-events: auto;
	}
</style>
