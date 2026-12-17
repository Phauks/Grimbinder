<script lang="ts">
	import type { VoiceCall } from '#lib/features/voice/voice-call.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';

	/**
	 * Where a phone's call would be, once the Storyteller has taken it out (Trevor, 2026-12-17:
	 * moderation mockups OK'd): no faces, no chat, one line saying why. Nothing otherwise.
	 */
	interface Props {
		call: VoiceCall;
	}
	let { call }: Props = $props();
</script>

{#if call.moderation.removed}
	<NoneState as="div" text={t('voice.moderation.removed')} testid="call-removed" />
{/if}
