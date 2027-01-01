<script lang="ts">
	import CallControls from '#lib/features/voice/CallControls.svelte';
	import { screensHere } from '#lib/features/voice/call-screen.svelte.ts';
	import type { VoiceCall } from '#lib/features/voice/voice-call.svelte.ts';
	import { noteMoment } from '#lib/features/surveys/moments.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import { channelCall } from './channel-call.svelte.ts';
	import ShareScreen from './ShareScreen.svelte';

	/** This device's microphone, camera, screen and way out of the voice channel it is in. */
	interface Props {
		call: VoiceCall;
		/** Sharing the screen has a button too, where there is room and the browser can. */
		screen?: boolean;
	}
	let { call, screen = true }: Props = $props();
</script>

<CallControls {call} react={false} />
{#if screen && screensHere()}<ShareScreen {call} />{/if}
<IconButton
	outlined
	icon="callLeave"
	label={t('voice-channels.leave')}
	data-testid="channel-leave"
	onclick={() => {
		channelCall.leave();
		noteMoment('left-call');
	}}
/>
