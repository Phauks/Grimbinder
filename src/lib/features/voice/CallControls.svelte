<script lang="ts">
	import type { MediaKind } from '#lib/core/sync/room-voice.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { holding } from '#lib/ui/primitives/holding.ts';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import { callSettings } from './call-settings.svelte.ts';
	import { gameCallOf } from './game-call.svelte.ts';
	import type { VoiceCall } from './voice-call.svelte.ts';

	/**
	 * This device's microphone and camera, on its own face (Trevor, 2026-12-17: "audio and video
	 * controls for yourself should be on your video, not separate places"; no Join or Leave: in
	 * the room is in the call while the game has it on). Before this device is in the call they
	 * set how it joins; in it they turn each on and off, and either way are remembered for the
	 * next game. Each stays in place, off, while the Storyteller has the call's voice or video
	 * off (CallSwitch), or in a browser that can't send cameras in calls (send-media.ts), and the
	 * microphone while others are muted for a nomination.
	 *
	 * With push to talk on, the microphone is held to talk instead, so a tablet with no bottom
	 * bar and no keyboard has a button too.
	 */
	interface Props {
		call: VoiceCall;
		/** Just the one, beside its drop-down in the set-up (CallSetup). */
		only?: MediaKind;
	}
	let { call, only }: Props = $props();
	const talk = gameCallOf()?.talk;

	const inCall = $derived(call.status === 'in');
	const usable = $derived(
		call.on &&
			!call.moderation.removed &&
			(call.status === 'ready' ||
				// In the call with no microphone (refused, or none): listening only.
				(inCall && call.camera))
	);
	const micOn = $derived(inCall ? !call.muted.audio : callSettings.current.mic);
	const cameraOn = $derived(inCall ? !call.muted.video : callSettings.current.camera);

	function toggle(kind: MediaKind): void {
		const on = kind === 'audio' ? !micOn : !cameraOn;
		callSettings.update(kind === 'audio' ? { mic: on } : { camera: on });
		if (inCall) call.mute(kind, !on);
	}
</script>

<span class="controls" data-testid="call-controls">
	{#if only !== 'video'}
		{#if talk?.on}<IconButton
				outlined
				icon={talk.talking ? 'mic' : 'micOff'}
				label={t('voice.talk.hold')}
				aria-pressed={talk.talking}
				disabled={!talk.ready}
				data-testid="call-mic"
				{@attach holding((on) => talk.hold(on))}
			/>{:else}<IconButton
				outlined
				icon={micOn ? 'mic' : 'micOff'}
				label={micOn ? t('voice.call.micOff') : t('voice.call.micOn')}
				aria-pressed={!micOn}
				disabled={!usable || !call.canTalk}
				data-testid="call-mic"
				onclick={() => toggle('audio')}
			/>{/if}
	{/if}
	{#if only !== 'audio'}<IconButton
			outlined
			icon={cameraOn ? 'camera' : 'cameraOff'}
			label={cameraOn ? t('voice.call.cameraOff') : t('voice.call.cameraOn')}
			aria-pressed={!cameraOn}
			disabled={!usable || !call.canShow}
			data-testid="call-camera"
			onclick={() => toggle('video')}
		/>{/if}
</span>

<style>
	.controls {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
	}
</style>
