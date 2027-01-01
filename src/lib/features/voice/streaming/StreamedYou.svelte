<script lang="ts">
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import type { VoiceCall } from '../voice-call.svelte.ts';

	/**
	 * When someone starts to stream the game, everyone else is asked once, with both switches off,
	 * whether their voice and camera go on it; closing it leaves them off. A late joiner is asked
	 * as they arrive. The streamer has the same switches beside their link (StreamThis), and their
	 * device reads Twitch, once they have connected it.
	 */
	interface Props {
		call: VoiceCall;
	}
	let { call }: Props = $props();

	const live = $derived(call.stream?.live);
	/** Whose stream this device last asked about, so a new link doesn't ask again (not shown). */
	let asked: string | undefined;
	let open = $state(false);

	$effect(() => {
		// The waiting room's call has none: back from it is no reason to ask again.
		if (!call.stream) return;
		const by = live?.by;
		if (by === asked) return;
		asked = by;
		open = by !== undefined && by !== call.you;
	});

	let onTwitch = $state(false);
	$effect(() => {
		// Fetched for whoever streams, so nobody else's game downloads it. It stays once
		// on: what the stream's end asks of it comes after the stream.
		if (live && live.by === call.you) onTwitch = true;
	});
</script>

<LazyDialog load={() => import('./StreamedYouDialog.svelte')} bind:open {call} />
{#if onTwitch}{#await import('#lib/features/twitch/StreamedOnTwitch.svelte') then { default: StreamedOnTwitch }}<StreamedOnTwitch
			{call}
		/>{/await}{/if}
