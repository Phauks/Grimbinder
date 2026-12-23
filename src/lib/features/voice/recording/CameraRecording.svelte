<script lang="ts">
	import { onDestroy } from 'svelte';
	import { YOU } from '../call-faces.ts';
	import type { VoiceCall } from '../voice-call.svelte.ts';
	import { inTheOpen } from '#lib/core/record/camera-clips.ts';
	import { CameraRecorder } from './camera-recorder.ts';

	/**
	 * Films this device's own camera while its owner talks in the open, when the room films them
	 * (camera-recorder.ts). Nothing on screen: the Recording mark already says so.
	 */
	interface Props {
		call: VoiceCall;
	}
	let { call }: Props = $props();

	const recorder = new CameraRecorder();
	let talkedAt: number | undefined;
	const TICK_MS = 250;
	function tick() {
		const now = Date.now();
		if (call.speaking.includes(YOU)) talkedAt = now;
		const rec = call.recording;
		recorder.follow({
			recorded: rec.on && rec.camera && !!call.you && rec.cameras.includes(call.you),
			open: inTheOpen(call.view, call.you),
			cameraOn: call.status === 'in' && !call.muted.video,
			micOn: !call.muted.audio,
			track: call.local?.getVideoTracks()[0],
			recording: rec.recording,
			talkedAt,
			now
		});
	}
	const timer = setInterval(tick, TICK_MS);
	onDestroy(() => {
		clearInterval(timer);
		// Leaving the game screen: what was being filmed is thrown away, not sent half-way.
		recorder.drop();
	});
</script>
