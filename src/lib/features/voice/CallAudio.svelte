<script lang="ts">
	import { onDestroy } from 'svelte';
	import { YOU } from './call-faces.ts';
	import { callSettings } from './call-settings.svelte.ts';
	import { gameCallOf } from './game-call.svelte.ts';
	import { Loudspeaker } from './loudspeaker.ts';
	import { OwnPicture } from './own-picture.ts';
	import { SpeakingMeter } from './speaking.ts';
	import type { RemoteMedia, VoiceCall } from './voice-call.svelte.ts';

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

	const meter = new SpeakingMeter(
		(ids) => {
			call.speaking = ids;
			paceOwnPicture();
		},
		() => call.stats()
	);

	// This device's own camera sends more while its owner talks or signs, and less while they
	// listen (own-picture.ts).
	const picture = new OwnPicture();
	const FOLLOW_MS = 500;
	function paceOwnPicture() {
		const now = Date.now();
		if (call.speaking.includes(YOU)) picture.talked(now);
		const { view } = call;
		const carried = call.voiceOn && view?.communication[view.phase].voice !== 'off';
		const { signs } = callSettings.current;
		const voice = {
			carried,
			signing: signs,
			micOn: !call.muted.audio,
			measured: meter.hearing
		};
		void picture.follow(call.cameraSender, voice, now);
	}
	const following = setInterval(paceOwnPicture, FOLLOW_MS);
	onDestroy(() => clearInterval(following));

	$effect(() => {
		const own = call.local && !call.muted.audio ? (call.voice.stream ?? call.local) : undefined;
		meter.watch(
			voices.map((media) => ({ id: media.speaker, stream: media.stream })),
			own && { id: YOU, stream: own }
		);
	});
	onDestroy(() => meter.stop());

	const gameCall = gameCallOf();
	const loudspeaker = new Loudspeaker();
	onDestroy(() => loudspeaker.stop());

	/**
	 * Started by the call's keeper, which knows when the browser holds sound back for a tap, at
	 * the volume this device has set for them (VolumeList).
	 */
	function play({ stream, speaker }: RemoteMedia) {
		return (audio: HTMLAudioElement) => {
			const release = call.keeper.play(audio, stream);
			const voice = loudspeaker.add(audio, stream);
			$effect(() => voice.at(gameCall?.volumes?.of(speaker) ?? 1));
			return () => {
				voice.stop();
				release();
				audio.srcObject = null;
			};
		};
	}
</script>

{#each voices as media (media.mid)}
	<audio autoplay {@attach play(media)}></audio>
{/each}
