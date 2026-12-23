<script lang="ts">
	import { onDestroy } from 'svelte';
	import { YOU } from '../call-faces.ts';
	import type { VoiceCall } from '../voice-call.svelte.ts';
	import { CameraRecorder } from './camera-recorder.ts';

	/**
	 * Films this device's own camera while its owner talks, when the room films them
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
			cameraOn: call.status === 'in' && !call.muted.video,
			track: call.local?.getVideoTracks()[0],
			recording: rec.recording,
			talkedAt,
			now
		});
	}
	const timer = setInterval(tick, TICK_MS);
	onDestroy(() => {
		clearInterval(timer);
		recorder.stop();
	});
</script>
