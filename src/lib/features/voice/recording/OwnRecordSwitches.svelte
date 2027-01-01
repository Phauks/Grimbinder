<script lang="ts">
	import { resolve } from '$app/paths';
	import { isCo } from '#lib/core/sync/room-voice.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import type { VoiceCall } from '../voice-call.svelte.ts';
	import { keptKeys } from '../recordings.ts';
	import { filmType } from './camera-recorder.ts';
	import { chooseOwnRecording, type OwnRecordingChange } from './own-recording.ts';

	/**
	 * This person's own two Record switches (consent-wording.md): both off every game until
	 * they turn one on, which first asks that they are 18 or over. In the Record you dialog and
	 * in Call, kept in place and off while recording is off.
	 */
	interface Props {
		call: VoiceCall | undefined;
		/** Call's own copy also opens the Recordings page; the Record you dialog's doesn't. */
		withRecordings?: boolean;
	}
	let { call, withRecordings = false }: Props = $props();
	const kept = keptKeys().length > 0;
	// Another Storyteller isn't recorded: what is kept is kept for the first one's account.
	const on = $derived(!!call?.recording.on && !isCo(call.you));
	const canFilm = filmType() !== undefined;
	/** Bumped when a switch was refused, so it shows off again (the room was told nothing). */
	let refused = $state(0);
	async function choose(change: OwnRecordingChange): Promise<void> {
		if (call && !(await chooseOwnRecording(call, change))) refused++;
	}
</script>

<span class="own" data-testid="record-own">
	{#key refused}
		<Toggle
			fromRoom
			label={t('voice.record.voice')}
			checked={!!call?.recording.me}
			disabled={!on}
			onChange={(voice) => void choose({ voice })}
		/>
		<!-- This device films its own camera (CameraRecording); one that can't keeps it off. -->
		<Toggle
			fromRoom
			label={t('voice.record.camera')}
			description={t('voice.record.cameraWhen')}
			note={canFilm ? undefined : t('voice.record.cameraCant')}
			checked={!!call?.recording.camera}
			disabled={!on || !canFilm}
			onChange={(camera) => void choose({ camera })}
		/>
	{/key}
	{#if withRecordings}
		<!-- In place, off, until this device has a recording to play. -->
		{#if kept}
			<Button variant="quiet" icon="recording" href={resolve('/recordings')}
				>{t('voice.recordings.open')}</Button
			>
		{:else}
			<Button variant="quiet" icon="recording" disabled>{t('voice.recordings.open')}</Button>
		{/if}
	{/if}
</span>

<style>
	.own {
		display: grid;
		gap: var(--space-2);
	}
</style>
