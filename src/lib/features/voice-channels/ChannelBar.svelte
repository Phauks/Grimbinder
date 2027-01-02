<script lang="ts">
	import { resolve } from '$app/paths';
	import { itemOfCall } from '#lib/core/protocol/messages/messages-protocol.ts';
	import { chatPath } from '#lib/core/sync/message-push.ts';
	import { draftHash } from '#lib/features/drafts/draft-link.ts';
	import { YOU } from '#lib/features/voice/call-faces.ts';
	import CallBar from '#lib/features/voice/CallBar.svelte';
	import { showGameCall, type GameCall } from '#lib/features/voice/game-call.svelte.ts';
	import type { VoiceCall } from '#lib/features/voice/voice-call.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { channelCall, type ChannelPlace } from './channel-call.svelte.ts';
	import ChannelButtons from './ChannelButtons.svelte';
	import ChannelFaces from './ChannelFaces.svelte';

	/**
	 * The voice channel this device is in, on every page: which one, who is there, and its
	 * microphone, camera and way out.
	 */
	interface Props {
		held: GameCall;
		call: VoiceCall;
		place: ChannelPlace;
		foot?: boolean;
	}
	let { held, call, place, foot = false }: Props = $props();
	// The frame draws a new bar for another call.
	// svelte-ignore state_referenced_locally
	showGameCall(held);

	/** Back to the channel, or to the editor of the item whose people talk. */
	const href = $derived.by(() => {
		const item = itemOfCall(place.channel);
		return item
			? resolve('/game-designer') + draftHash(item)
			: resolve('/') + chatPath(place.channel).slice(1);
	});
	const speaking = $derived(
		call.speaking.map((id) => channelCall.people[id === YOU ? (call.you ?? '') : id]?.username)
	);
</script>

{#snippet faces()}<ChannelFaces
		people={Object.values(channelCall.people)}
		{speaking}
		most={2}
	/>{/snippet}
{#snippet buttons()}<ChannelButtons {call} screen={!foot} />{/snippet}

<CallBar
	{href}
	label={t('voice-channels.yours')}
	icon="sound"
	name={place.name}
	line={call.problem ?? place.group}
	live={call.status === 'in'}
	{foot}
	testid="channel-bar"
	aside={foot ? undefined : faces}
	{buttons}
/>
