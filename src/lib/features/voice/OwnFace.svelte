<script lang="ts">
	import type { CallFace } from './call-faces.ts';
	import CallControls from './CallControls.svelte';
	import CallFaceView from './CallFaceView.svelte';
	import type { VoiceCall } from './voice-call.svelte.ts';

	/**
	 * This device's own face, with its microphone and camera on it (Trevor, 2026-12-17: "audio
	 * and video controls for yourself should be on your video, not separate places"). The same
	 * in every view: the middle of the board, or the column beside it.
	 */
	interface Props {
		call: VoiceCall;
		face: CallFace;
	}
	let { call, face }: Props = $props();
</script>

<span class="own" data-testid="call-own-face">
	<CallFaceView {face} speaking={call.speaking.includes(face.id)} />
	<span class="controls"><CallControls {call} /></span>
</span>

<style>
	.own {
		position: relative;
		display: block;
		inline-size: 100%;
		block-size: 100%;
	}
	/* Along the top, clear of the name at the foot. */
	.controls {
		position: absolute;
		inset-inline: 0;
		inset-block-start: var(--space-1);
		display: flex;
		justify-content: center;
		z-index: var(--z-above);
	}
</style>
