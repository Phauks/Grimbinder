/**
 * Keeps this device's captions going with its call: who it listens to, and which names it spells
 * right. It runs only while its owner reads captions or keeps the Transcript, in a call, with
 * the model downloaded (captions-model.svelte.ts).
 */
import { untrack } from 'svelte';
import { inSampleFrame } from '#lib/features/room/host-storage.ts';
import { callSettings } from '../call-settings.svelte.ts';
import type { VoiceCall } from '../voice-call.svelte.ts';
import { captionsModel } from './captions-model.svelte.ts';
import type { Voice } from './voice-listener.ts';

/**
 * The voices to write down: of the people this device hears who agreed to it, and its owner's own
 * as it is sent. Their own words are for them alone here, so those need no agreement (Trevor,
 * 2026-12-25: "I should see my own voice transcribe").
 */
function voicesOf(call: VoiceCall): Voice[] {
	const { speakers } = call.captions.state;
	const heard = call.remote.filter(
		({ kind, speaker }) => kind === 'audio' && speakers.includes(speaker)
	);
	const own = call.muted.audio ? undefined : (call.voice.stream ?? call.local);
	// None of its own while the microphone is still opening.
	const mine = own?.getAudioTracks().length ? own : undefined;
	return [
		...heard.map(({ speaker, stream }) => ({ speaker, stream })),
		...(mine && call.you ? [{ speaker: call.you, stream: mine }] : [])
	];
}

/** Call from a component's setup; `names` are the game's own, such as its script's characters. */
export function followCaptions(
	current: () => VoiceCall | undefined,
	names: () => readonly string[]
): void {
	const call = $derived(current());
	// A waiting room is no part of the game, so nothing said there goes in the Transcript.
	const reads = $derived(
		callSettings.current.captions || (callSettings.current.transcript && !call?.waitingRoom)
	);
	// The Features page's sample call has its lines ready, and no sound to write them from.
	const on = $derived(!!call?.on && call.status === 'in' && reads && !inSampleFrame());
	$effect(() => {
		if (on) void captionsModel.look();
	});
	const running = $derived(on && captionsModel.state === 'ready');
	$effect(() => {
		if (!running || !call) return;
		const { captions } = call;
		untrack(() => captions.start());
		return () => captions.stop();
	});
	$effect(() => {
		if (running && call) call.captions.hear(voicesOf(call));
	});
	const spelled = $derived(JSON.stringify([...Object.values(call?.names ?? {}), ...names()]));
	$effect(() => {
		if (running && call) call.captions.spell(JSON.parse(spelled) as string[]);
	});
}
