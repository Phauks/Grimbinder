<script lang="ts">
	import type { VoiceCall } from './voice-call.svelte.ts';

	/**
	 * Everyone's voice in the call, played once for the whole game screen: mounted beside the
	 * screen, not in the tiles, so it carries on on another tab, in a closed sheet or with
	 * cameras hidden.
	 */
	interface Props {
		call: VoiceCall;
	}
	let { call }: Props = $props();
	const voices = $derived(call.remote.filter((media) => media.kind === 'audio'));

	function play(stream: MediaStream) {
		return (audio: HTMLAudioElement) => {
			audio.srcObject = stream;
			return () => {
				audio.srcObject = null;
			};
		};
	}
</script>

{#each voices as media (media.mid)}
	<audio autoplay {@attach play(media.stream)}></audio>
{/each}
