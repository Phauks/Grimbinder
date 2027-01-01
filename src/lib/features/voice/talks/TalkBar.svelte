<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import type { VoiceCall } from '../voice-call.svelte.ts';
	import type { TalkNow } from './talk-now.ts';

	/**
	 * A private talk's controls: Invite and Leave, icons alone where the words don't fit
	 * (`compact`, the middle of a phone's board). This device's microphone and camera are the
	 * game screen's own (CallControls). The Storyteller's word with a player has none: the
	 * Storyteller ends it. A spectator who watches only stops.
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

{#if (talk.watches && !talk.along) || talk.own}
	<div class="bar">
		{#if talk.watches}
			<Button icon="callRemove" onclick={leave}>{t('voice.talk.stopWatching')}</Button>
		{:else if compact}
			<IconButton outlined icon="add" label={t('voice.talk.invite')} onclick={invite} />
			<IconButton outlined icon="callRemove" label={t('voice.talk.leave')} onclick={leave} />
		{:else}
			<Button icon="add" onclick={invite}>{t('voice.talk.invite')}</Button>
			<Button icon="callRemove" onclick={leave}>{t('voice.talk.leave')}</Button>
		{/if}
	</div>
{/if}
{#if talk.own}<LazyDialog
		load={() => import('./TalkInviteSheet.svelte')}
		bind:open={inviting}
		{call}
		soon
	/>{/if}

<style>
	.bar {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: var(--space-1);
	}
	/* The icons alone sit on the script's logo: a ground of their own. */
	.bar :global(.icon-button) {
		background: var(--surface-raised);
	}
</style>
