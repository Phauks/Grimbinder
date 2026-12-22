<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import type { VoiceCall } from './voice-call.svelte.ts';

	/**
	 * The Storyteller starts and ends the room's call (online play), its voice and its video
	 * apart (Trevor, 2026-12-17: "make voice and video separate controls, a game can have one but
	 * not the other, ex) charades, audio only games"). The call is on while either is; both off
	 * ends it for everyone. Typed chat is a third switch (Trevor, 2026-12-17: "even if voice and
	 * video is on, having chat on is still a storyteller decision"), and works with both off.
	 * Under them, who is heard in a nomination (Trevor, 2026-12-22: "Storyteller should allow
	 * setting to mute non nominators or nominated"); off by default.
	 */
	interface Props {
		call: VoiceCall;
		/** This game's nominations open on players' devices, so the room knows of them. */
		nominations: boolean;
	}
	let { call, nominations }: Props = $props();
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
	<Toggle
		label={t('voice.call.chat')}
		checked={call.chatOn}
		onChange={(on) => call.control({ type: 'voice-on', on, kind: 'chat' })}
	/>
	<Toggle
		label={t('voice.call.muteOthers')}
		checked={call.moderation.quietNominations ?? false}
		disabled={!nominations || !call.on || !call.voiceOn}
		onChange={(on) => call.control({ type: 'voice-quiet-nominations', on })}
	/>
</span>

<style>
	.switches {
		display: grid;
		gap: var(--space-2);
	}
</style>
