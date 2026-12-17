<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import type { VoiceCall } from './voice-call.svelte.ts';

	/**
	 * Join, then the microphone and camera, in the call's head row. Each keeps its place: before
	 * joining, Join and microphone-only sit where the microphone and camera go. No Leave (Trevor,
	 * 2026-12-17: "leave the call doesn't seem like a necessary thing"): off is off, nothing is
	 * sent, and leaving the room leaves the call.
	 */
	interface Props {
		call: VoiceCall;
	}
	let { call }: Props = $props();
	const joined = $derived(call.status === 'in' || call.status === 'joining');
	const canJoin = $derived(call.status === 'ready' && !call.moderation.removed);
</script>

<div class="controls" data-testid="call-controls">
	{#if joined}
		<IconButton
			outlined
			icon={call.muted.audio ? 'micOff' : 'mic'}
			label={call.muted.audio ? t('voice.call.micOn') : t('voice.call.micOff')}
			aria-pressed={call.muted.audio}
			disabled={call.status !== 'in'}
			data-testid="call-mic"
			onclick={() => call.mute('audio', !call.muted.audio)}
		/>
		<IconButton
			outlined
			icon={call.muted.video || !call.camera ? 'cameraOff' : 'camera'}
			label={call.muted.video ? t('voice.call.cameraOn') : t('voice.call.cameraOff')}
			aria-pressed={call.muted.video}
			disabled={call.status !== 'in' || !call.camera}
			data-testid="call-camera"
			onclick={() => call.mute('video', !call.muted.video)}
		/>
	{:else}
		<IconButton
			outlined
			icon="mic"
			label={t('voice.call.joinAudio')}
			disabled={!canJoin}
			data-testid="call-join-audio"
			onclick={() => void call.join(false)}
		/>
		<Button
			variant="accent"
			icon="camera"
			disabled={!canJoin}
			data-testid="call-join"
			onclick={() => void call.join(true)}>{t('voice.call.join')}</Button
		>
	{/if}
</div>

<style>
	.controls {
		display: flex;
		align-items: center;
		gap: var(--space-1);
	}
</style>
