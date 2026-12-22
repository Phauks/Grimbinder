<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import CallControls from '../CallControls.svelte';
	import type { VoiceCall } from '../voice-call.svelte.ts';
	import type { TalkNow } from './talk-now.ts';
	import TalkInviteSheet from './TalkInviteSheet.svelte';

	/**
	 * A private talk's controls: this device's microphone and camera, Invite and Leave. `compact`
	 * draws the last two as icons where the words don't fit (the middle of a phone's board).
	 * The Storyteller's word with a player has neither: the Storyteller ends it. A spectator who
	 * watches is neither heard nor seen, so they only stop.
	 */
	interface Props {
		call: VoiceCall;
		talk: TalkNow;
		compact?: boolean;
	}
	let { call, talk, compact = false }: Props = $props();
	let inviting = $state(false);
	const invite = () => (inviting = true);
	const leave = () => call.control({ type: 'voice-talk', do: 'leave' });
</script>

<div class="bar">
	{#if talk.watches}<Button icon="callRemove" onclick={leave}>{t('voice.talk.stopWatching')}</Button
		>
	{:else}<CallControls {call} />{/if}
	{#if talk.own}
		{#if compact}
			<IconButton outlined icon="add" label={t('voice.talk.invite')} onclick={invite} />
			<IconButton outlined icon="callRemove" label={t('voice.talk.leave')} onclick={leave} />
		{:else}
			<Button icon="add" onclick={invite}>{t('voice.talk.invite')}</Button>
			<Button icon="callRemove" variant="accent" onclick={leave}>{t('voice.talk.leave')}</Button>
		{/if}
	{/if}
</div>
{#if talk.own}<TalkInviteSheet bind:open={inviting} {call} />{/if}

<style>
	.bar {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: var(--space-1);
	}
</style>
