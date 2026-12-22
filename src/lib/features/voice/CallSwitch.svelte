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
	 */
	interface Props {
		call: VoiceCall;
		/** The three side by side, where there is a line for them (a party game's lobby). */
		row?: boolean;
	}
	let { call, row = false }: Props = $props();
</script>

<span class="switches" class:row data-testid="call-switch">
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
</span>

<style>
	.switches {
		display: grid;
		gap: var(--space-2);
	}
	.row {
		grid-template-columns: repeat(3, minmax(0, 1fr));
		column-gap: var(--space-4);
	}
</style>
