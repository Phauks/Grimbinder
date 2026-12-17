<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import type { VoiceCall } from './voice-call.svelte.ts';

	/**
	 * The Storyteller starts and ends the room's call (online play): on, every phone in the room
	 * gets the call bar and camera tiles; off, the call ends for everyone.
	 */
	interface Props {
		call: VoiceCall;
	}
	let { call }: Props = $props();
</script>

<span data-testid="call-switch">
	<Toggle
		label={t('voice.call.on')}
		checked={call.on}
		onChange={(on) => call.control({ type: 'voice-on', on })}
	/>
</span>
