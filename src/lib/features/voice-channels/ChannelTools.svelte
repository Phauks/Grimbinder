<script lang="ts">
	import { callTrouble } from '#lib/features/voice/call-state.ts';
	import { showGameCall, type GameCall } from '#lib/features/voice/game-call.svelte.ts';
	import ReactButton from '#lib/features/voice/ReactButton.svelte';
	import type { VoiceCall } from '#lib/features/voice/voice-call.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';

	/** A quick emoji, and this device's microphone, camera, captions and how loud each person is. */
	interface Props {
		held: GameCall;
		call: VoiceCall;
	}
	let { held, call }: Props = $props();
	// Another call is another page of it.
	// svelte-ignore state_referenced_locally
	showGameCall(held);
</script>

<ReactButton {call} />
<IconButton
	outlined
	icon="settings"
	label={t(callTrouble(call) ? 'voice.setup.openTrouble' : 'voice.setup.open')}
	disabled={!call.on}
	data-testid="channel-settings"
	onclick={() => (held.setupOpen = true)}
/>
