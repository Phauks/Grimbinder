<script lang="ts">
	import type { VoiceCall } from '#lib/features/voice/voice-call.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { channelCall } from './channel-call.svelte.ts';

	/** Shares this device's screen in its voice channel, or stops, for people old enough for a camera there. */
	interface Props {
		call: VoiceCall;
	}
	let { call }: Props = $props();
	const { screen } = $derived(call);

	async function toggle(): Promise<void> {
		if (screen.own) return screen.stop();
		// The browser opens its picker only for a press, so the press after this answer does.
		if (channelCall.asksAge) return void (await channelCall.mayBeSeen());
		try {
			await screen.share();
		} catch {
			toast(t('voice.screen.failed'));
		}
	}
</script>

<IconButton
	outlined
	icon={screen.own ? 'stopShare' : 'shareScreen'}
	label={t(screen.own ? 'voice.screen.stop' : 'voice.screen.share')}
	aria-pressed={!!screen.own}
	disabled={!screen.own &&
		(call.status !== 'in' ||
			!call.camera ||
			(!channelCall.asksAge && (!screen.may || !!screen.who)))}
	data-testid="channel-share"
	onclick={() => void toggle()}
/>
