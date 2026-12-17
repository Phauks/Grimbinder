<script lang="ts">
	import { onDestroy } from 'svelte';
	import { YOU } from './call-faces.ts';
	import { SpeakingMeter } from './speaking.ts';
	import type { VoiceCall } from './voice-call.svelte.ts';

	/**
	 * Everyone's voice in the call, played once for the whole game screen: mounted beside the
	 * screen, not in the tiles, so it carries on on another tab, in a closed sheet or with
	 * cameras hidden. It also hears who is talking, yourself included, so their faces light up.
	 */
	interface Props {
		call: VoiceCall;
	}
	let { call }: Props = $props();
	const voices = $derived(call.remote.filter((media) => media.kind === 'audio'));

	const meter = new SpeakingMeter((ids) => (call.speaking = ids));
	$effect(() => {
		const own = call.local && !call.muted.audio ? [{ id: YOU, stream: call.local }] : [];
		meter.watch([...voices.map((media) => ({ id: media.speaker, stream: media.stream })), ...own]);
	});
	onDestroy(() => meter.stop());

	/** Started by the call's keeper, which knows when the browser holds sound back for a tap. */
	function play(stream: MediaStream) {
		return (audio: HTMLAudioElement) => {
			const release = call.keeper.play(audio, stream);
			return () => {
				release();
				audio.srcObject = null;
			};
		};
	}
</script>

{#each voices as media (media.mid)}
	<audio autoplay {@attach play(media.stream)}></audio>
{/each}
