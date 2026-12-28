<script lang="ts">
	import { onDestroy, untrack } from 'svelte';
	import { SPOKE_EVERY_MS } from '#lib/core/sync/voice-channel.ts';
	import { YOU } from '#lib/features/voice/call-faces.ts';
	import CallAudio from '#lib/features/voice/CallAudio.svelte';
	import CallSetup from '#lib/features/voice/CallSetup.svelte';
	import { followGameCall } from '#lib/features/voice/game-call.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import AskToPlay from './AskToPlay.svelte';
	import { channelCall } from './channel-call.svelte.ts';
	import { facesShown } from './faces-shown.svelte.ts';

	/**
	 * This device's call in a voice channel, joined and played whichever page is open: the app's
	 * frame mounts it while the device is in one. It draws nothing but the call's set-up, which a
	 * first call opens.
	 */
	const held = followGameCall(
		() => {
			const { socket, place } = channelCall;
			return socket && place
				? { socket, code: place.channel, noStoryteller: true, channel: channelCall }
				: undefined;
		},
		'player',
		() => undefined
	);
	channelCall.held = held;
	onDestroy(() => {
		if (channelCall.held === held) channelCall.held = undefined;
	});

	const call = $derived(held.main);
	$effect(() => {
		if (call) call.people = channelCall.people;
	});

	// Cameras and a shared screen come only while something on this page shows them.
	$effect(() => {
		if (!call) return;
		for (const id of Object.keys(channelCall.people)) {
			if (id === call.you) continue;
			const seen = facesShown.has(id);
			untrack(() => call.unseen.seen(id, seen));
		}
	});
	$effect(() => call?.unseen.screenHidden(!facesShown.stage));

	// The channel ends once nobody has talked for a while, so each device says when its person does.
	const talking = $derived(!!call?.speaking.includes(YOU));
	$effect(() => {
		if (!talking) return;
		untrack(() => channelCall.spoke());
		const again = setInterval(() => channelCall.spoke(), SPOKE_EVERY_MS);
		return () => clearInterval(again);
	});

	// They said they are old enough for a camera here: it comes on once the server lets it.
	$effect(() => {
		if (!channelCall.cameraWanted || call?.status !== 'in' || !call.canShow) return;
		untrack(() => {
			channelCall.cameraWanted = false;
			call.mute('video', false);
		});
	});

	// What whoever runs the call does to this person. Taken out of the call is said where it was.
	let was: { muted: boolean; cameraOff: boolean } | undefined;
	$effect(() => {
		if (!call?.view) return;
		const now = { muted: !!call.moderation.muted, cameraOff: !!call.moderation.cameraOff };
		untrack(() => {
			const who = channelCall.runBy;
			if (was && was.muted !== now.muted)
				toast(t(now.muted ? 'voice-channels.muted' : 'voice-channels.unmuted', { who }));
			if (was && was.cameraOff !== now.cameraOff)
				toast(t(now.cameraOff ? 'voice-channels.cameraOff' : 'voice-channels.cameraOn', { who }));
		});
		was = now;
	});
</script>

{#if call}<CallAudio {call} />{/if}
<CallSetup gameCall={held} />
<AskToPlay />
