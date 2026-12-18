<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import type { VoiceCall } from './voice-call.svelte.ts';

	/**
	 * The Storyteller starts and ends the room's call (online play), its voice and its video
	 * apart (Trevor, 2026-12-17: "make voice and video separate controls, a game can have one but
	 * not the other, ex) charades, audio only games"). The call is on while either is; both off
	 * ends it for everyone.
	 */
	interface Props {
		call: VoiceCall;
	}
	let { call }: Props = $props();
</script>

<span class="switches" data-testid="call-switch">
	<Toggle
		label={t('voice.call.voice')}
		checked={call.on && call.voiceOn}
		onChange={(on) => call.control({ type: 'voice-on', on, kind: 'audio' })}
	/>
	<Toggle
		label={t('voice.call.video')}
		checked={call.on && call.videoOn}
		onChange={(on) => call.control({ type: 'voice-on', on, kind: 'video' })}
	/>
</span>

<style>
	.switches {
		display: grid;
		gap: var(--space-2);
	}
</style>
