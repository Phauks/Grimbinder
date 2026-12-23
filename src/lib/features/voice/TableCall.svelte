<script lang="ts">
	import { heldOf } from '#lib/core/sync/room-voice-moderation.ts';
	import { callFaces, ownFace } from './call-faces.ts';
	import CallControls from './CallControls.svelte';
	import CallFaceView from './CallFaceView.svelte';
	import CallSetupButton from './CallSetupButton.svelte';
	import CallSwitch from './CallSwitch.svelte';
	import CaptionsStrip from './CaptionsStrip.svelte';
	import { facesOf } from './faces-of.ts';
	import { gameCallOf } from './game-call.svelte.ts';
	import OwnFace from './OwnFace.svelte';

	/**
	 * The room's call on a screen with no board to put faces on: a party game's lobby, and the
	 * games whose play is a page (Trevor, 2026-12-22: "We want video and Audio for all games").
	 * Voice, Video and Chat on the device that opened the room, and while the call is on
	 * everyone's face, yours last, over your microphone and camera, and the captions this device
	 * reads. Nothing outside a room.
	 */
	const gameCall = gameCallOf();
	const call = $derived(gameCall?.call);
	const faces = $derived(call?.on ? callFaces(facesOf(call), false) : []);
</script>

{#if call && (call.reachable || gameCall?.holdsSwitches)}
	<div class="table-call" data-testid="table-call">
		{#if gameCall?.holdsSwitches}<CallSwitch {call} row />{/if}
		{#if call.on}
			<ul class="faces">
				{#each faces as face (face.id)}
					<li data-testid="call-tile">
						<CallFaceView
							{face}
							speaking={call.speaking.includes(face.id)}
							{...heldOf(call.moderation, face.id)}
						/>
					</li>
				{/each}
				<li><OwnFace {call} face={ownFace(facesOf(call))} /></li>
			</ul>
			{#if gameCall?.captioned}<CaptionsStrip {call} />{/if}
			<span class="yours"><CallControls {call} /><CallSetupButton /></span>
		{:else if call.discord}
			<span class="yours"><CallControls {call} /></span>
		{/if}
	</div>
{/if}

<style>
	.table-call {
		display: grid;
		gap: var(--space-2);
	}
	.faces {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(calc(2.2 * var(--tap-target)), 1fr));
		gap: var(--space-2);
		align-items: start;
	}
	.yours {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
	}
	/* Small on a phone, so the game itself stays on the screen under them. */
	@media (min-width: 60rem) {
		.faces {
			grid-template-columns: repeat(auto-fill, minmax(calc(3 * var(--tap-target)), 1fr));
		}
	}
	li {
		min-inline-size: 0;
	}
</style>
